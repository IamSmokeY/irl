# irl

My portfolio and blog, built with HTML, CSS and JavaScript.

[Portfolio](https://msdarshankirthic.com) · [Blog](https://msdarshankirthic.com/blog) · [Résumé](https://msdarshankirthic.com/resume)

![Darshan Kirthic M S · Backend and Applied AI Engineer](dist/assets/images/share.png)

## Run locally

Requires Python 3.10+ and Node.js 22+.

```sh
python3 build.py
npx wrangler@4.173.1 dev --local --port 8747
```

Open [localhost:8747](http://localhost:8747/).

When replacing `dist/resume.pdf`, refresh `resume-page.png` and the 1200×630 `resume-preview.png` in `dist/assets/images/` from the same PDF.

## Deployment

[GitHub Actions](.github/workflows/deploy.yml) runs checks on each push to `main` and deploys to Cloudflare Workers.

---

Weather by [Open-Meteo](https://open-meteo.com/) · Moon imagery by [NASA](https://svs.gsfc.nasa.gov/4720/) · [All rights reserved](LICENSE)
