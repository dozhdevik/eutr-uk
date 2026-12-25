# Мемориальный сайт-похоронка ПАО «ЕвроТранс» (EUTR)

Сатирический интерактивный одностраничник памяти краха ПАО «ЕвроТранс» (АЗС «Трасса»).

## 🚀 Деплой в Cloudflare Pages

Проект полностью автономен, не требует сборки (чистый HTML5, CSS3, ES6 JavaScript, Web Audio API).

### Вариант 1: Через веб-панель Cloudflare (Самый простой, 1 минута)
1. Зайдите в [Cloudflare Dashboard](https://dash.cloudflare.com/) ➔ **Workers & Pages** ➔ **Create application** ➔ вкладка **Pages**.
2. Выберите **Upload assets** (Прямая загрузка).
3. Укажите имя проекта (например, `eurotrans-rip`).
4. Перетащите в окно загрузки всю папку `eurotrans-rip` (где лежит файл `index.html`).
5. Нажмите **Deploy site** — ваш сайт моментально доступен на бесплатном домене вида `*.pages.dev`!

### Вариант 2: Через Wrangler CLI (из терминала)
```bash
npx wrangler pages deploy . --project-name=eurotrans-rip
```

### Вариант 3: Через GitHub / GitLab репозиторий
1. Загрузите файлы в репозиторий.
2. В Cloudflare Pages выберите **Connect to Git**.
3. Параметры сборки:
   - **Framework preset**: `None`
   - **Build command**: *(оставьте пустым)*
   - **Build output directory**: `.` (или корень репозитория)

---

## 🛡 Лицензии и авторские права (АП)
- **Изображения**: Вся графика выполнена в виде встроенных **векторных SVG и Canvas-анимаций** собственного авторства, распространяемых как **Public Domain / CC0**.
- **Звуковые эффекты**: Звук погребального колокола маржин-колла и треск свечей синтезируются браузером "на лету" через **Web Audio API** — никаких скачанных аудиофайлов и риска страйков за звук.
- **Шрифты**: Подключаются напрямую через Google Fonts (свободные открытые лицензии OFL — Open Font License).

---

## 📈 Живая котировка EUTR через бесплатный Cloudflare Worker

Чтобы обычный Chrome не помечал сайт «Не защищено» из-за сертификата Минцифры на `iss.moex.com`, фронт запрашивает цену с `/api/price`.

1. В Cloudflare Dashboard откройте **Workers & Pages → Create → Create Worker** (например, `eutr-price`) и вставьте код:

```javascript
export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
        },
      });
    }

    const reqUrl = new URL(request.url);
    const debugMode = reqUrl.searchParams.get('debug') === '1';
    const headers = {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': debugMode ? 'no-store' : 'public, max-age=30',
    };

    const tvHeaders = {
      'Content-Type': 'application/json',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      'Origin': 'https://www.tradingview.com',
      'Referer': 'https://www.tradingview.com/',
    };

    const tvPayloads = [
      {
        symbols: { tickers: ['RUS:EUTR', 'MOEX:EUTR'], query: { types: [] } },
        columns: ['name', 'close', 'change'],
      },
      {
        filter: [{ left: 'name', operation: 'equal', right: 'EUTR' }],
        options: { lang: 'ru' },
        symbols: { query: { types: [] } },
        columns: ['name', 'close', 'change'],
        range: [0, 5],
      },
    ];

    const debugInfo = {};

    for (let i = 0; i < tvPayloads.length; i++) {
      try {
        const res = await fetch('https://scanner.tradingview.com/russia/scan', {
          method: 'POST',
          headers: tvHeaders,
          body: JSON.stringify(tvPayloads[i]),
        });
        const text = await res.text();
        debugInfo['tv_' + i] = { status: res.status, body: text.slice(0, 300) };

        if (res.ok) {
          const json = JSON.parse(text);
          const item = (json?.data || []).find(
            (x) => Array.isArray(x?.d) && typeof x.d[1] === 'number' && x.d[1] > 0
          );
          if (item) {
            return new Response(
              JSON.stringify({
                ticker: 'EUTR',
                symbol: item.s,
                price: item.d[1],
                change: typeof item.d[2] === 'number' ? item.d[2] : null,
                source: 'TradingView',
              }),
              { headers }
            );
          }
        }
      } catch (e) {
        debugInfo['tv_err_' + i] = e.message;
      }
    }

    // Резервный источник: Smart-Lab (таблица акций)
    try {
      const slRes = await fetch('https://smart-lab.ru/q/shares/', {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
      });
      const html = await slRes.text();
      debugInfo.smartlab_status = slRes.status;
      const m = html.match(/\/q\/EUTR\/[\s\S]{0,600}?<td[^>]*>\s*([0-9]+(?:[.,][0-9]+)?)\s*<\/td>/i);
      if (m) {
        const price = parseFloat(m[1].replace(',', '.'));
        if (price > 0) {
          return new Response(
            JSON.stringify({ ticker: 'EUTR', price, source: 'Smart-Lab' }),
            { headers }
          );
        }
      }
    } catch (e) {
      debugInfo.smartlab_err = e.message;
    }

    return new Response(
      JSON.stringify(debugMode ? { error: 'Price not found', debug: debugInfo } : { error: 'Price not found' }),
      { status: 404, headers }
    );
  },
};
```

2. Нажмите **Deploy**.
3. Откройте **Settings → Domains & Routes** этого Worker → **Add → Route**:
   - **Zone**: `eutr.uk`
   - **Route**: `eutr.uk/api/price*`
   (Либо замените `PRICE_API_URL` в `index.html` и `future/index.html` на URL воркера `https://eutr-price.<ваш-ник>.workers.dev`.)
