export default {
  fetch(request) {
    if (!['GET', 'HEAD'].includes(request.method)) {
      return new Response(null, {status: 405, headers: {Allow: 'GET, HEAD'}});
    }
    const {pathname} = new URL(request.url);
    const file = pathname === '/' ? '/index.html' : pathname;
    if (!Object.hasOwn(assets, file)) return new Response('Не найдено', {status: 404});
    const [type, data] = assets[file];
    return new Response(request.method === 'HEAD' ? null : Uint8Array.from(atob(data), ch => ch.charCodeAt(0)), {
      headers: {
        'Content-Type': type + (type.startsWith('text/') ? '; charset=utf-8' : ''),
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff'
      }
    });
  }
};
