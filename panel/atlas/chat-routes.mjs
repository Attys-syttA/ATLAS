// Reached only through the authenticated loopback gateway of the registered panel.
export async function body(req, allowed, max = 16 * 1024) {
  const fail = () => { throw new TypeError('invalid'); };
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > max) fail('too_long', 413);
    chunks.push(chunk);
  }
  let doc;
  try { doc = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { fail('json'); }
  if (!doc || typeof doc !== 'object' || Array.isArray(doc) || Object.keys(doc).some(k => !allowed.includes(k))) fail('fields');
  return doc;
}

async function planRequest(plan, req, summary) {
  const fields = ['session','operation','model','chat','revision','settings','confirm'];
  const input = summary ? await body(req, [...fields, 'confirmSummary']) :
    await body(req, [...fields, 'draft'], 64 * 1024);
  // A socket closing during inference is distinct from a fully read POST body.
  const connection = req.socket;
  if (connection.destroyed) throw Error('interrupted');
  const disconnected = () => {
    try { plan.stop(input); } catch { /* Session already closed. */ }
  };
  connection.once('close', disconnected);
  try { return await (summary ? plan.summarize(input) : plan.send(input)); }
  finally { connection.off('close', disconnected); }
}

export function chatRoutes(plan, openai, codex) {
  return async (req, send, key) => {
    if (plan && ['GET /api/chatgpt/status', 'POST /api/chatgpt/login', 'POST /api/chatgpt/logout', 'POST /api/chatgpt/send', 'POST /api/chatgpt/stop',
      'POST /api/chatgpt/list', 'POST /api/chatgpt/read', 'POST /api/chatgpt/remove', 'POST /api/chatgpt/summarize'].includes(key)) {
      try {
        const result = key.endsWith('/status') ? plan.status() :
          key.endsWith('/stop') ? plan.stop(await body(req, ['session','operation'])) :
          key.endsWith('/login') ? await plan.login(await body(req, ['account'])) :
          key.endsWith('/logout') ? await plan.logout(await body(req, ['session'])) :
          key.endsWith('/list') ? plan.history('list', await body(req, ['session','before'])) :
          key.endsWith('/read') ? plan.history('read', await body(req, ['session','chat','revision','before'])) :
          key.endsWith('/remove') ? plan.history('remove', await body(req, ['session','chat','revision','confirm'])) :
          await planRequest(plan, req, key.endsWith('/summarize'));
        return send(200, JSON.stringify(result));
      } catch (e) {
        const reason = ['busy','invalid','permission','limit','ineligible','unavailable','expired','interrupted','stopped','idle','deadline','login','stale_chat','storage','summary_required'].includes(e.message) ? e.message : 'invalid';
        return send(400, JSON.stringify({ error: reason }));
      }
    }
    if (openai && ['GET /api/openai/status', 'POST /api/openai/quote', 'POST /api/openai/send'].includes(key)) {
      try {
        const result = key.endsWith('/status') ? openai.status() :
          key.endsWith('/quote') ? openai.quote(await body(req, ['model', 'pairs', 'draft'], 72 * 1024)) :
          await openai.send(await body(req, ['id', 'confirm']));
        return send(200, JSON.stringify(result));
      } catch (e) {
        const reason = ['confirm','limit','input','size','uncertain'].includes(e.code) ? e.code :
          e instanceof TypeError ? 'input' : 'ledger';
        return send(400, JSON.stringify({ error: reason }));
      }
    }
    if (codex) {
      try {
        if (key === 'GET /api/codex/billing') return send(200, JSON.stringify({ mode: await codex.billing() }));
        if (key === 'GET /api/codex/threads') return send(200, JSON.stringify(codex.list()));
        if (key === 'POST /api/szal/elo') return send(200, JSON.stringify(await codex.live(await body(req, ['thread','cursor']))));
        if (key === 'POST /api/codex/send') return send(200, JSON.stringify(await codex.send(await body(req, ['thread','revision','draft','billing'], 64 * 1024))));
      } catch (e) {
        const error = ['scope','policy','queueBusy','stale','invalid','sensitive','cli'].includes(e.code) ? e.code : 'unknown';
        return send(409, JSON.stringify({ error }));
      }
    }
    req.resume();
    return send(405);
  };
}
