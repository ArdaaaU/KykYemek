import { buildPushHTTPRequest } from '@pushforge/builder';

const ALLOWED_ORIGINS = [
  'https://kykyemek.vercel.app',
  'https://kykyemek.pages.dev',
];

function getCorsHeaders(request) {
  const origin = request.headers.get('Origin') || '';
  const isLocal = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  const allowedOrigin = ALLOWED_ORIGINS.includes(origin) || isLocal
    ? origin
    : ALLOWED_ORIGINS[0];

  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Vary': 'Origin',
  };
}

function jsonResponse(data, status, request) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...getCorsHeaders(request),
    },
  });
}

function isValidSubscription(sub) {
  if (!sub || typeof sub !== 'object') return false;
  if (typeof sub.endpoint !== 'string') return false;
  if (!sub.keys || typeof sub.keys.p256dh !== 'string' || typeof sub.keys.auth !== 'string') {
    return false;
  }

  let url;
  try {
    url = new URL(sub.endpoint);
  } catch {
    return false;
  }

  if (url.protocol !== 'https:') return false;
  const host = url.hostname.toLowerCase();
  if (host === 'localhost' || /^(\d{1,3}\.){3}\d{1,3}$/.test(host) || host.includes(':')) {
    return false;
  }

  const b64url = /^[A-Za-z0-9\-_=]+$/;
  if (!b64url.test(sub.keys.p256dh) || !b64url.test(sub.keys.auth)) return false;

  return true;
}

async function endpointKey(endpoint) {
  const bytes = new TextEncoder().encode(endpoint);
  const hashBuffer = await crypto.subtle.digest('SHA-256', bytes);
  const hex = Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `sub:${hex}`;
}

function getIstanbulDateParts(date = new Date()) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Istanbul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  });
  const parts = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
  };
}

async function fetchMenu(env) {
  const menuUrl = env.MENU_URL || 'https://kykyemek.vercel.app/menu.json';
  const res = await fetch(menuUrl, {
    headers: { 'Cache-Control': 'no-cache' },
  });
  if (!res.ok) {
    throw new Error(`menu.json fetch failed: ${res.status}`);
  }
  return res.json();
}

function buildMealPayload(menu, mode, trDate) {
  const dayKey = String(trDate.day);
  const isCurrentMonth = menu && menu.year === trDate.year && menu.month === trDate.month;

  if (!isCurrentMonth) {
    return null;
  }

  if (mode === 'breakfast') {
    const item = menu.breakfast?.[dayKey];
    if (!item) return null;
    const extras = [item.s, item.y].filter((v) => v && v !== '-').join(' • ');
    return {
      title: `☀️ KYK Kahvaltı Menüsü (${trDate.day} ${menu.monthName})`,
      body: extras ? `${item.a} • ${extras}` : item.a,
      url: 'https://kykyemek.vercel.app/',
      tag: `kyk-breakfast-${trDate.year}-${trDate.month}-${trDate.day}`,
    };
  }

  const item = menu.dinner?.[dayKey];
  if (!item) return null;
  const extras = [item.c, item.y].filter((v) => v && v !== '-').join(' • ');
  return {
    title: `🍽️ KYK Akşam Yemeği (${trDate.day} ${menu.monthName})`,
    body: extras ? `${item.a} • ${extras}` : item.a,
    url: 'https://kykyemek.vercel.app/',
    tag: `kyk-dinner-${trDate.year}-${trDate.month}-${trDate.day}`,
  };
}

async function sendSinglePush(env, subscription, payload) {
  const { endpoint, headers, body } = await buildPushHTTPRequest({
    privateJWK: env.VAPID_PRIVATE_KEY,
    subscription,
    message: {
      payload,
      adminContact: env.VAPID_SUBJECT || 'mailto:ardautancak@gmail.com',
      options: {
        ttl: 3600 * 4,
        urgency: 'normal',
      },
    },
  });

  const response = await fetch(endpoint, {
    method: 'POST',
    headers,
    body,
  });

  return response.status;
}

async function broadcastPush(env, payload) {
  let cursor;
  let sent = 0;
  let removed = 0;
  let failed = 0;

  do {
    const list = await env.SUBSCRIPTIONS.list({ prefix: 'sub:', cursor, limit: 100 });
    const batchSize = 20;

    for (let i = 0; i < list.keys.length; i += batchSize) {
      const slice = list.keys.slice(i, i + batchSize);
      await Promise.all(
        slice.map(async ({ name }) => {
          try {
            const raw = await env.SUBSCRIPTIONS.get(name);
            if (!raw) return;
            const sub = JSON.parse(raw);
            const status = await sendSinglePush(env, sub, payload);
            if (status >= 200 && status < 300) {
              sent++;
            } else if (status === 404 || status === 410) {
              await env.SUBSCRIPTIONS.delete(name);
              removed++;
            } else {
              failed++;
            }
          } catch (err) {
            console.error('Push error for', name, err);
            failed++;
          }
        })
      );
    }

    cursor = list.list_complete ? undefined : list.cursor;
  } while (cursor);

  return { sent, removed, failed };
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: getCorsHeaders(request) });
    }

    const url = new URL(request.url);

    if (request.method === 'GET' && url.pathname === '/health') {
      return jsonResponse({ ok: true, service: 'kykyemek-push' }, 200, request);
    }

    if (request.method === 'POST' && url.pathname === '/subscribe') {
      let body;
      try {
        body = await request.json();
      } catch {
        return jsonResponse({ ok: false, error: 'Invalid JSON' }, 400, request);
      }

      const sub = body.subscription || body;
      if (!isValidSubscription(sub)) {
        return jsonResponse({ ok: false, error: 'Invalid push subscription' }, 400, request);
      }

      const key = await endpointKey(sub.endpoint);
      await env.SUBSCRIPTIONS.put(
        key,
        JSON.stringify({
          endpoint: sub.endpoint,
          keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth },
          updatedAt: new Date().toISOString(),
        })
      );

      return jsonResponse({ ok: true }, 200, request);
    }

    if (request.method === 'POST' && url.pathname === '/unsubscribe') {
      let body;
      try {
        body = await request.json();
      } catch {
        return jsonResponse({ ok: false, error: 'Invalid JSON' }, 400, request);
      }

      const endpoint = body.endpoint || body.subscription?.endpoint;
      if (typeof endpoint !== 'string' || !endpoint.startsWith('https://')) {
        return jsonResponse({ ok: false, error: 'Invalid endpoint' }, 400, request);
      }

      const key = await endpointKey(endpoint);
      await env.SUBSCRIPTIONS.delete(key);
      return jsonResponse({ ok: true }, 200, request);
    }

    if (request.method === 'POST' && url.pathname === '/test') {
      let body;
      try {
        body = await request.json();
      } catch {
        return jsonResponse({ ok: false, error: 'Invalid JSON' }, 400, request);
      }

      const sub = body.subscription || body;
      if (!isValidSubscription(sub)) {
        return jsonResponse({ ok: false, error: 'Invalid push subscription' }, 400, request);
      }

      const trDate = getIstanbulDateParts();
      const mode = body.mode === 'breakfast' || body.mode === 'dinner'
        ? body.mode
        : (trDate.hour < 12 ? 'breakfast' : 'dinner');

      let payload = {
        title: '🔔 KYK Yemek Bildirimleri Aktif!',
        body: 'Sabah 09:00 ve Akşam 16:00 menüleri cebinize gelecek 🍽️',
        url: 'https://kykyemek.vercel.app/',
        tag: 'kyk-test',
      };

      try {
        const menu = await fetchMenu(env);
        const mealPayload = buildMealPayload(menu, mode, trDate);
        if (mealPayload) {
          payload = {
            title: '🔔 Bildirimler Aktif! ' + mealPayload.title,
            body: mealPayload.body,
            url: mealPayload.url,
            tag: 'kyk-test',
          };
        }
      } catch (err) {
        console.warn('Test menu fetch fallback:', err);
      }

      try {
        const status = await sendSinglePush(env, sub, payload);
        return jsonResponse({ ok: status >= 200 && status < 300, status }, 200, request);
      } catch (err) {
        console.error('Test push failed:', err);
        return jsonResponse({ ok: false, error: 'Push send failed' }, 502, request);
      }
    }

    if (request.method === 'POST' && url.pathname === '/broadcast') {
      const auth = request.headers.get('Authorization') || '';
      if (!env.ADMIN_SECRET || auth !== `Bearer ${env.ADMIN_SECRET}`) {
        return jsonResponse({ ok: false, error: 'Unauthorized' }, 401, request);
      }

      let body = {};
      try {
        body = await request.json();
      } catch {
        // Optional body
      }

      let payload;
      if (body.title && body.body) {
        payload = {
          title: body.title,
          body: body.body,
          url: body.url || 'https://kykyemek.vercel.app/',
          tag: body.tag || 'kyk-manual',
        };
      } else {
        const trDate = getIstanbulDateParts();
        const mode = body.mode || (trDate.hour < 12 ? 'breakfast' : 'dinner');
        const menu = await fetchMenu(env);
        payload = buildMealPayload(menu, mode, trDate);
        if (!payload) {
          return jsonResponse({ ok: false, error: 'No menu for current TR date' }, 404, request);
        }
      }

      const result = await broadcastPush(env, payload);
      return jsonResponse({ ok: true, payload, result }, 200, request);
    }

    return jsonResponse({ ok: false, error: 'Not found' }, 404, request);
  },

  async scheduled(event, env) {
    const trDate = getIstanbulDateParts();
    const mode = event.cron === '0 6 * * *'
      ? 'breakfast'
      : event.cron === '0 13 * * *'
        ? 'dinner'
        : (trDate.hour < 12 ? 'breakfast' : 'dinner');

    try {
      const menu = await fetchMenu(env);
      const payload = buildMealPayload(menu, mode, trDate);
      if (!payload) {
        console.log('Skipping push: menu.json does not match current TR date', trDate);
        return;
      }

      const result = await broadcastPush(env, payload);
      console.log(`Scheduled ${mode} push completed:`, result);
    } catch (err) {
      console.error('Scheduled push failed:', err);
    }
  },
};
