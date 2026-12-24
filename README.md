<p align="center">
  <img src="./icon.svg" alt="Illustrated matcha and boba cups" width="96" height="96">
</p>

<h1 align="center">Sis's Tea House</h1>

<p align="center">A personal journal for your favorite matcha orders, boba combinations, and drinks to try next.</p>

<p align="center"><a href="https://bigdaddy7toes.github.io/TeaHouse/"><strong>Open the tea journal</strong></a></p>

## What you can do

| Section | What it’s for |
| --- | --- |
| **Matcha journal** | Record the tea, café, syrup flavors, and add-ons for each drink. Rate it out of 100. |
| **Boba journal** | Save your go-to tea, bubbles, and toppings so you can order the same combination again. |
| **Wishlist** | Save drinks you want to try, including their ingredients, café, and an optional rating. |
| **Recommendations** | Find cafés and boba shops through Google Maps by entering a city or ZIP code. |
| **Profile** | Add a display name, favorite flavor notes, and a short bio. |

Sort your matcha and boba collections by rating, name, or date added.

## Your journal data

Entries and profile details are stored in the browser you use. **Export backup** downloads a JSON copy of your journal and profile. The current app supports export only.

You can install the journal from a supported browser. Once the app has cached its files, you can use the journal offline. The café finder requires an internet connection and sends your city or ZIP code to Google Maps when you search.

## Local development

The frontend uses HTML, CSS, and vanilla JavaScript. Serve the repository with any static web server. For example, with Python 3 installed:

```sh
git clone https://github.com/BigDaddy7Toes/TeaHouse.git
cd TeaHouse
python3 -m http.server 8000 --bind 127.0.0.1
```

On Windows, use `py -3 -m http.server 8000 --bind 127.0.0.1`. Open [http://127.0.0.1:8000](http://127.0.0.1:8000).

- [`index.html`](./index.html) and [`styles.css`](./styles.css) define the interface.
- [`app.js`](./app.js) handles journal entries, local storage, backups, and map searches.
- [`manifest.json`](./manifest.json) and [`sw.js`](./sw.js) support installation and offline use.
- [`server.py`](./server.py) provides an alternative local server with an optional OpenMenu endpoint.
