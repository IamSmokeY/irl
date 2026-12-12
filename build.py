"""Build the portfolio, pinned posts and machine-readable site files."""

from argparse import ArgumentParser
from html import escape
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin
from xml.etree.ElementTree import TreeBuilder
from zipfile import ZIP_DEFLATED, ZipFile


class Portfolio(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tree = TreeBuilder()

    def handle_starttag(self, tag, attrs):
        self.tree.start(tag, dict(attrs))
        if tag in ("link", "meta", "img", "br", "input"):
            self.tree.end(tag)

    def handle_startendtag(self, tag, attrs):
        self.tree.start(tag, dict(attrs))
        self.tree.end(tag)

    def handle_endtag(self, tag):
        self.tree.end(tag)

    def handle_data(self, data):
        self.tree.data(data)


def text(node):
    return " ".join("".join(node.itertext()).split())


def link(node, label=None):
    return f"[{label or text(node)}]({node.attrib['href']})"


def bullets(lines):
    return "\n".join("- " + line for line in lines)


def parse(source):
    parser = Portfolio()
    parser.feed(source)
    parser.close()
    return parser.tree.close()


def pinned_post(article):
    anchor = article.find(".//h2/a")
    date = text(article.find(".//time"))
    publication = text(article.find("div/span"))
    teaser = text(article.find(".//p[@class='dek']"))
    return f'''<a class="paper" href="{escape(anchor.attrib["href"])}" target="_blank" rel="noopener noreferrer">
  <span class="stamp">{escape(date)} <span>{escape(publication)}</span></span>
  <div>
    <h3>{escape(text(anchor))}</h3>
    <p>{escape(teaser)}</p>
  </div>
  <svg class="i" aria-hidden="true"><use href="#ne" /></svg>
</a>'''


def build(directory):
    blog = parse((directory / "blog.html").read_text())
    posts = blog.findall(".//article")
    pinned = [pinned_post(a) for a in posts if a.get("data-pinned") == "true"]
    home = (directory / "index.html").read_text()
    start, end = "<!-- pinned posts -->", "<!-- end pinned posts -->"
    before, rest = home.split(start)
    _, after = rest.split(end)
    if not pinned:
        raise ValueError('Mark at least one blog article with data-pinned="true"')
    label = "Pinned post" if len(pinned) == 1 else "Pinned posts"
    before = before.replace("Pinned posts", "Pinned post").replace("Pinned post", label)
    indent = before.rsplit("\n", 1)[-1]
    block = "\n".join([start, *pinned, end])
    home = before + block.replace("\n", "\n" + indent) + after
    page = parse(home)
    canonical = page.find(".//link[@rel='canonical']").attrib["href"]
    resume_page = parse((directory / "resume.html").read_text())
    resume_url = urljoin(canonical, "resume")
    preview = urljoin(canonical, "assets/images/resume-preview.png")
    for selector, attr, expected in [
        ("link[@rel='canonical']", "href", resume_url),
        ("meta[@property='og:url']", "content", resume_url),
        ("meta[@property='og:image']", "content", preview),
        ("meta[@name='twitter:image']", "content", preview),
        ("a[@class='pdf']", "href", "resume.pdf"),
        ("a[@class='sheet']", "href", "resume.pdf"),
        ("a[@class='sheet']/img", "src", "assets/images/resume-page.png"),
    ]:
        node = resume_page.find(".//" + selector)
        if node is None or node.get(attr) != expected:
            raise ValueError(f"Expected {selector} in resume.html to point to {expected}")
    resume_link = page.find(".//a[@class='cv']")
    for node, attr, asset in [
        (resume_link, "href", "resume.pdf"),
        (page.find(".//meta[@property='og:image']"), "content", "assets/images/share.png"),
    ]:
        if node.attrib[attr] != urljoin(canonical, asset) or not (directory / asset).is_file():
            raise ValueError(f"Expected {asset} at the site root and in the page metadata or links")
    with (directory / "resume.pdf").open("rb") as pdf:
        if pdf.read(5) != b"%PDF-":
            raise ValueError("resume.pdf is not a PDF")
    name = page.find(".//meta[@name='author']").attrib["content"]
    role = text(page.find(".//div[@class='eyebrow']"))
    city = text(page.find(".//div[@class='contact-row']//p"))
    intro = text(page.find(".//div[@class='wrap cover-copy']/p"))
    summary = page.find(".//meta[@property='og:description']").attrib["content"]
    resume = link(resume_link)
    profiles = [link(a, a.attrib["title"]) for a in page.findall(".//div[@class='social']/a")]
    email = page.find(".//div[@class='foot']/a")
    profiles[0] = link(email)
    leetcode = link(page.find(".//a[@class='leetcode']"))
    project = page.find(".//div[@class='split project']")
    apps = [
        link(a, label)
        for a, label in zip(
            project.findall(".//a"),
            ["Open Memory app", "Open Memory source on GitHub"],
            strict=True,
        )
    ]
    blog_url = blog.find(".//link[@rel='canonical']").attrib["href"]
    writing = [
        "## Blog",
        f"[All posts]({blog_url})",
        bullets(
            text(a.find(".//time"))
            + " · "
            + text(a.find("div/span"))
            + " — "
            + link(a.find(".//h2/a"))
            for a in posts
        ),
    ]
    degree = page.find(".//article[@class='degree']")
    education = [
        "## Education",
        text(degree.find(".//h3")) + " · " + text(degree.find(".//p[@class='degree-name']")),
        text(degree.find(".//div[@class='stamp']"))
        + " · "
        + text(degree.find(".//p[@class='campus']")),
    ]
    research = degree.find("div[@class='degree-research']")
    education.append(link(research.find("a"), text(research.find("h4"))))
    job = page.find(".//article[@class='split job']")
    usage = job.find(".//div[@class='usage']")
    title = f"# {name}"
    position = link(job.find(".//h3/a")) + " · " + text(job.find(".//div[@class='position']"))
    totals = bullets(
        text(row.find("dd")) + " " + text(row.find("dt")).lower() for row in usage.findall("dl/div")
    )
    project_intro = text(project.find("div/p"))
    guide = [
        title,
        f"> {role} in {city}. {summary}",
        "## Portfolio",
        bullets(["[Full portfolio in Markdown](index.md)", resume]),
        "## Experience",
        position + " · " + text(usage.find("h4")),
        totals,
        "## Open Memory",
        project_intro,
        bullets(apps),
        *writing,
        *education,
        "## Contact and profiles",
        bullets(profiles),
    ]
    body = [
        title,
        f"> {role} in {city}.",
        intro,
        resume,
        "## Experience",
        "### " + position,
        " · ".join(
            [text(job.find(".//div[@class='stamp']"))]
            + [text(s) for s in job.findall(".//p[@class='progression']/span")]
        ),
        "#### " + text(usage.find("h4")),
        totals,
    ]
    for item in job.findall(".//ul[@class='results']/li"):
        body.append("#### " + text(item.find("h4")))
        body.extend(text(p) for p in item.findall("p"))
    for panel in job.findall(".//div[@class='stage-copy']"):
        body.append("#### " + text(panel.find("h5")))
        body.extend(text(p) for p in panel.findall("p"))
    internship = page.find(".//article[@class='previous']")
    body += [
        "### " + text(internship.find(".//h3")) + " · " + internship.find("div/p").text.strip(),
        text(internship.find("div/div")),
        text(internship.find("p")),
        link(internship.find(".//a")),
        "## Skills",
        bullets(
            "**"
            + text(col.find("h4"))
            + "** — "
            + ", ".join(text(li) for li in col.findall("ul/li"))
            for col in page.findall(".//section[@id='skills']/div")
        ),
        leetcode,
    ]
    retrieval = page.find(".//div[@class='retrieval']")
    body += [
        "## " + text(project.find("div/h3")).rstrip("."),
        text(project.find("div/div")),
        project_intro,
        bullets(apps),
        "### " + text(retrieval.find("div/h4")),
    ]
    body.extend(text(p) for p in retrieval.findall("div/p"))
    body += [
        retrieval.find(".//figcaption").text.strip(),
        bullets(
            text(row.find("span")) + " — " + text(row.find("strong"))
            for row in retrieval.findall(".//div[@class='rank']")
        ),
        *writing,
        *education,
        text(research.find("p")),
        "## After hours",
        bullets(
            "**" + text(a.find(".//h3")) + "** — " + text(a.find(".//p"))
            for a in page.findall(".//div[@class='off-hours']/article")
        ),
        "## Contact",
        bullets(profiles),
    ]
    files = {
        "index.html": home,
        "llms.txt": "\n\n".join(guide) + "\n",
        "index.md": "\n\n".join(body) + "\n",
        "robots.txt": f"User-agent: *\nAllow: /\nSitemap: {urljoin(canonical, 'sitemap.xml')}\n",
        "sitemap.xml": (
            '<?xml version="1.0" encoding="UTF-8"?>\n'
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
            f"  <url><loc>{escape(canonical)}</loc></url>\n"
            f"  <url><loc>{escape(blog_url)}</loc></url>\n"
            f"  <url><loc>{escape(resume_url)}</loc></url>\n"
            "</urlset>\n"
        ),
    }
    for filename, content in files.items():
        path = directory / filename
        if not path.exists() or path.read_text() != content:
            path.write_text(content)


# Never ship unlisted files, even from a local checkout with preview caches.
ASSETS = [
    "assets/css/style.css",
    "assets/fonts/OFL-Anton.txt",
    "assets/fonts/OFL-DMSans.txt",
    "assets/fonts/OFL-IBMPlexMono.txt",
    "assets/fonts/anton.woff2",
    "assets/fonts/dm-sans.woff2",
    "assets/fonts/ibm-plex-mono.woff2",
    "assets/images/ai-drive.svg",
    "assets/images/coimbatore-lake.webp",
    "assets/images/darshan.jpg",
    "assets/images/lake-print.svg",
    "assets/images/mark.svg",
    "assets/images/moon/ldem_3_8bit.jpg",
    "assets/images/moon/lroc_color_2k.jpg",
    "assets/images/open-memory-notebook.webp",
    "assets/images/share.png",
    "assets/images/resume-page.png",
    "assets/images/resume-preview.png",
    "assets/js/lake.js",
    "assets/js/site.js",
    "assets/videos/open-memory.mp4",
    "blog.html",
    "index.html",
    "resume.html",
    "resume.pdf",
]
SOURCE_FILES = [
    ".github/workflows/deploy.yml",
    "wrangler.toml",
    "worker.js",
    ".gitignore",
    "LICENSE",
    "README.md",
    "build.py",
    "functions/api/weather.js",
] + ["dist/" + name for name in ASSETS]
GENERATED = ["index.md", "llms.txt", "robots.txt", "sitemap.xml"]


def package(root, destination):
    dist = root / "dist"
    if destination.resolve().is_relative_to(dist.resolve()):
        raise ValueError("Choose an archive directory outside dist/")
    destination.mkdir(parents=True, exist_ok=True)
    for name in SOURCE_FILES + ["dist/" + name for name in GENERATED]:
        path = root / name
        if (
            not path.is_file()
            or path.is_symlink()
            or not path.resolve().is_relative_to(root.resolve())
        ):
            raise ValueError(f"Expected a regular project file at {path}")
    with ZipFile(destination / "portfolio.zip", "w", ZIP_DEFLATED) as output:
        for name in ASSETS + GENERATED:
            output.write(dist / name, name)
        output.write(root / "LICENSE", "LICENSE.txt")
    with ZipFile(destination / "portfolio-source.zip", "w", ZIP_DEFLATED) as output:
        for name in SOURCE_FILES:
            output.write(root / name, name)


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument(
        "--package",
        type=Path,
        metavar="DIR",
        help="Also write the static site and source archives to DIR",
    )
    args = parser.parse_args()
    root = Path(__file__).resolve().parent
    build(root / "dist")
    if args.package:
        package(root, args.package)
