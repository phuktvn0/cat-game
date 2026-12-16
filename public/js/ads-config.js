window.CAT_ADS_CONFIG = Object.assign({
      publisherId: "",
      testMode: false,
      soundControl: true
    }, window.CAT_ADS_CONFIG);
    (function(){
      var cfg = window.CAT_ADS_CONFIG;
      var runtime = window.CAT_RUNTIME_CONFIG || {};
      var publisher = runtime.adsPublisherId || cfg.publisherId;
      var hasPub = typeof publisher === 'string' && /^ca-pub-\d{10,}$/.test(publisher);
      var isHttp = /^https?:$/.test(location.protocol);
      var dev = location.protocol === 'file:' || ['localhost', '127.0.0.1', '[::1]', '::1'].includes(location.hostname)
        || /\.(localhost|test)$/.test(location.hostname);
      var testing = runtime.adsTestMode === true || cfg.testMode === true;
      var mode = 'off';
      if (hasPub && isHttp) {
        // Máy phát triển luôn dùng chế độ thử của Google để không tạo lượt hiển thị thật.
        mode = testing || dev ? 'google-test' : 'live';
      } else if (dev || testing) {
        mode = 'simulated';
      }

      var liveReady = false;
      if (mode === 'live' || mode === 'google-test') {
        window.adsbygoogle = window.adsbygoogle || [];
        window.adBreak = window.adConfig = function(o){ window.adsbygoogle.push(o); };
        var sc = document.createElement('script');
        sc.async = true;
        sc.crossOrigin = 'anonymous';
        sc.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(publisher);
        if (mode === 'google-test') sc.setAttribute('data-adbreak-test', 'on');
        sc.onerror = function(){ liveReady = false; };
        sc.onload = function(){
          liveReady = true;
          try { window.adConfig({ preloadAdBreaks: 'on', sound: cfg.soundControl === false ? 'off' : 'on' }); } catch(e){}
        };
        document.head.appendChild(sc);
      }

      function showPreviewModal(labelText) {
        return new Promise(function(resolve){
          var old = document.getElementById('cat-ad-preview-overlay');
          if (old) old.querySelector('#cat-ad-cancel').click();
          var en = window.__V46_BRIDGE__?.language?.() === 'en';
          var ov = document.createElement('div');
          ov.id = 'cat-ad-preview-overlay';
          ov.style.cssText = 'position:absolute;inset:0;z-index:999999;background:rgba(15,23,42,0.88);display:flex;align-items:center;justify-content:center;padding:20px;font-family:system-ui,-apple-system,sans-serif;';
          var box = document.createElement('div');
          box.style.cssText = 'width:100%;max-width:340px;background:#fff8eb;border:3px solid #5c3d2e;border-radius:18px;padding:20px;text-align:center;box-shadow:0 16px 40px rgba(0,0,0,0.45);color:#3b261b;';
          var sec = 3;
          box.innerHTML =
            '<div style="font-size:12px;font-weight:800;color:#d97706;letter-spacing:0.5px;margin-bottom:6px;">' + (en ? 'SIMULATED AD (TEST ONLY)' : 'QUẢNG CÁO GIẢ LẬP (CHỈ ĐỂ THỬ)') + '</div>' +
            '<div style="font-size:15px;font-weight:800;margin-bottom:10px;">' + String(labelText || (en ? 'Ad reward' : 'Nhận thưởng quảng cáo')).replace(/</g,'&lt;') + '</div>' +
            '<div style="background:#fef3c7;border:1.5px solid #f59e0b;border-radius:12px;padding:12px;font-size:12px;color:#78350f;margin-bottom:14px;">' + (en ? 'The release build shows a real ad here.' : 'Bản phát hành sẽ hiện quảng cáo thật ở đây.') + '</div>' +
            '<div id="cat-ad-cd" style="font-size:24px;font-weight:900;color:#0284c7;margin-bottom:14px;">' + (en ? '3 seconds left...' : 'Còn 3 giây...') + '</div>' +
            '<div style="display:flex;gap:10px;justify-content:center;">' +
              '<button id="cat-ad-cancel" style="flex:1;padding:10px;border-radius:10px;border:2px solid #cbd5e1;background:#f1f5f9;color:#475569;font-weight:700;cursor:pointer;">' + (en ? 'Cancel' : 'Hủy') + '</button>' +
              '<button id="cat-ad-claim" disabled style="flex:1.4;padding:10px;border-radius:10px;border:2px solid #15803d;background:#94a3b8;color:#fff;font-weight:800;cursor:not-allowed;">' + (en ? 'Watching (3s)' : 'Đang xem (3s)') + '</button>' +
            '</div>';
          ov.appendChild(box);
          document.getElementById('app').appendChild(ov);
          var done = false;
          var claimBtn = box.querySelector('#cat-ad-claim');
          var cancelBtn = box.querySelector('#cat-ad-cancel');
          var cdEl = box.querySelector('#cat-ad-cd');
          var iv = setInterval(function(){
            sec -= 1;
            if (sec > 0) {
              cdEl.textContent = en ? sec + 's left...' : 'Còn ' + sec + ' giây...';
              claimBtn.textContent = (en ? 'Watching (' : 'Đang xem (') + sec + 's)';
            } else {
              clearInterval(iv);
              cdEl.textContent = en ? '✅ Finished!' : '✅ Đã xem xong!';
              cdEl.style.color = '#16a34a';
              claimBtn.disabled = false;
              claimBtn.style.background = '#22c55e';
              claimBtn.style.cursor = 'pointer';
              claimBtn.textContent = en ? 'CLAIM REWARD' : 'NHẬN THƯỞNG';
            }
          }, 1000);
          function finish(ok){
            if (done) return;
            done = true;
            clearInterval(iv);
            ov.remove();
            resolve(ok);
          }
          cancelBtn.onclick = function(){ finish(false); };
          claimBtn.onclick = function(){ if (!claimBtn.disabled) finish(true); };
        });
      }

      window.CatWarehouseAds = {
        mode: function(){ return mode; },
        isSupported: function(){
          return mode === 'simulated' || liveReady;
        },
        showRewarded: function(placementName, labelText){
          if (mode === 'off') return Promise.resolve(false);
          window.CatFunnel?.track('ad_request');
          return requestAd().catch(function(){ return false; }).then(function(ok){
            window.CatFunnel?.track(ok ? 'ad_complete' : 'ad_cancel');
            return ok;
          });

          function requestAd(){
            if (mode === 'simulated') return showPreviewModal(labelText);
            if (!liveReady || typeof window.adBreak !== 'function') return Promise.resolve(false);
            return new Promise(function(resolve){
              var rewarded = false, settled = false;
              function done(ok){ if (!settled) { settled = true; resolve(ok); } }
              var fallbackTimer = setTimeout(function(){ done(false); }, 45000);
              try {
                window.adBreak({
                  type: 'reward',
                  name: placementName || 'reward_boost',
                  beforeAd: function(){},
                  afterAd: function(){},
                  beforeReward: function(showAdFn){ try { showAdFn(); } catch(e){ clearTimeout(fallbackTimer); done(false); } },
                  adDismissed: function(){ clearTimeout(fallbackTimer); done(false); },
                  adViewed: function(){ rewarded = true; clearTimeout(fallbackTimer); done(true); },
                  adBreakDone: function(info){
                    clearTimeout(fallbackTimer);
                    if (!settled) done(rewarded);
                  }
                });
              } catch(e) {
                clearTimeout(fallbackTimer);
                done(false);
              }
            });
          }
        }
      };
    })();
