/*
 * 12-22 갤럭시 공유 메뉴 받기(서비스 워커 조각, vite.config.ts workbox.importScripts).
 * manifest share_target이 POST(multipart)라서 공유한 글·주소·사진이 './share-target'으로 들어온다.
 *  - 글·주소: 예전처럼 시작 주소 쿼리(share_title·share_text·share_url)로 넘김 → src/ui/share-target.ts
 *  - 사진: 이 기기의 캐시(uke-share)에 잠시 두고 share_image=1로 알림 → 앱이 꺼내 읽은 뒤 바로 지움
 * 사진은 이 기기 밖으로 보내지 않는다.
 */
self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'POST') return;
  var url = new URL(req.url);
  var target = new URL('./share-target', self.registration.scope);
  if (url.origin !== target.origin || url.pathname !== target.pathname) return;
  event.respondWith((async function () {
    var q = new URLSearchParams();
    try {
      var form = await req.formData();
      ['share_title', 'share_text', 'share_url'].forEach(function (k) {
        var v = form.get(k);
        if (typeof v === 'string' && v) q.set(k, v.slice(0, 200000));
      });
      var files = form.getAll('share_image');
      var img = null;
      for (var i = 0; i < files.length; i++) {
        var f = files[i];
        if (f && typeof f !== 'string' && /^image\//.test(f.type) && f.size <= 20 * 1024 * 1024) { img = f; break; }
      }
      if (img) {
        var cache = await caches.open('uke-share');
        await cache.put(new URL('./shared-image', self.registration.scope).href, new Response(img, { headers: { 'Content-Type': img.type } }));
        q.set('share_image', '1');
      }
    } catch (e) {
      q.set('share_text', '');
    }
    return Response.redirect(new URL('./?' + q.toString(), self.registration.scope).href, 303);
  })());
});
