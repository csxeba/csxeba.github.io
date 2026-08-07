# Technical Specification Document: Personal Website & Portfolio

**Target Path:** `/data/Prog/vibe/vibe-personal-site/specification.md`  
**Repository:** [csxeba/csxeba.github.io](https://github.com/csxeba/csxeba.github.io)  
**Author:** Csaba Gór (Senior Machine Learning Engineer & AI Researcher)

---

## 1. Title & Executive Overview

### 1.1 Purpose
The purpose of this repository and website is to serve as the personal engineering portfolio, research showcase, and technical blog of **Csaba Gór**. The site highlights over a decade of combined biomedical and deep learning experience, spanning computational oncology, smart camera vision systems, reinforcement learning, keypoint detection, and neuroevolution.

### 1.2 Target Audience
- Technical Hiring Managers & AI Lead Researchers seeking Senior ML / AI Talent.
- Machine Learning Engineers & Peer Researchers interested in open-source AI projects (`trickster`, `evolute`, `brainforge`).
- Readers of technical research blogs and Jupyter notebook tutorials in Reinforcement Learning and Neuroevolution.

### 1.3 Core Value Proposition
A fast, elegant, dark-mode compatible Jekyll site powered by the `al-folio` theme that integrates verbatim CV data, automated Jupyter notebook post generation, and mathematical equation rendering without clutter or non-standard downloads.

---

## 2. Tech Stack & Architecture

| Component | Technology / Tool | Details |
| :--- | :--- | :--- |
| **Static Site Generator** | Jekyll 4.3+ | Ruby-based static site builder |
| **Theme** | `alshedivat/al-folio` | `remote_theme: alshedivat/al-folio` via `jekyll-remote-theme` |
| **Hosting Platform** | GitHub Pages | Automated deployment from repository root |
| **CI/CD Orchestration** | GitHub Actions | Automated build & deployment workflow (`.github/workflows/deploy.yml`) |
| **Runtime Environments** | Ruby 3.3 & Python 3.10 | Ruby for Jekyll site compilation; Python for notebook post generation |
| **Notebook Pipeline** | `scripts/convert_notebooks.py` | Custom script converting `_notebooks/*.ipynb` to Jekyll `_posts/*.md` |
| **Math Engine** | MathJax / LaTeX | Render mathematical notation in posts and pages |
| **Styling & Features** | Vanilla CSS / Dynamic Themes | Dark/Light mode toggle, responsive layout, glassmorphism UI elements |

---

## 3. Information Architecture & Routing

```
/ (Home / Hero Bio)          --> _pages/about.md
├── /cv/ (Full Curriculum Vitae) --> _pages/cv.md (Source: raw/cv_verbatim.md)
├── /projects/ (AI Portfolio) --> _pages/projects.md & _projects/*.md
│   ├── /projects/trickster/  --> _projects/trickster.md
│   ├── /projects/evolute/    --> _projects/evolute.md
│   └── /projects/brainforge/ --> _projects/brainforge.md
└── /blog/ (Research & Posts) --> _pages/blog.md & _posts/*.md
```

### 3.1 Page Breakdown

1. **Home / About (`/` -> `_pages/about.md`)**
   - Main landing hero section.
   - Highlights Senior ML & AI Researcher title, bio, core achievements, and research interest areas.
2. **Curriculum Vitae (`/cv/` -> `_pages/cv.md`)**
   - Full 100% inline rendering of CV matching `raw/cv_verbatim.md` verbatim.
   - Sections: Professional Experience, Open-Source AI Projects, Technical & Personal Strengths, Technical Skill Ratings, Education & Certifications, and About Me.
3. **Projects Showcase (`/projects/` -> `_pages/projects.md` & `_projects/`)**
   - Showcase cards for primary open-source projects:
     - **Trickster**: Deep Reinforcement Learning agents in TensorFlow 2.x.
     - **Evolute**: Evolutionary algorithm & Neuroevolution toolbox.
     - **Brainforge**: Pure Python & NumPy deep learning engine with explicit derivatives.
4. **Research Blog (`/blog/` -> `_pages/blog.md` & `_posts/`)**
   - Index of technical posts and Jupyter notebooks automatically converted during CI build.

---

## 4. Content & Messaging Rules

### 4.1 Seniority & Primary Focus
- **Primary Hero Title**: **Senior Machine Learning Engineer & AI Researcher**.
- **Highlighted Track Record**:
  - **Turbine Ltd.**: Virtual Lab projects (Target Discovery, Clinical Positioning, ADC Modeling) and Virtual Cell Model architectural pivots.
  - **Continental DL Competence Center**: AI/Computer Vision component for front-facing smart camera system, IP Sprints leadership, keypoint detection patent application, and 2.5x hardware runtime speedup with 15% accuracy gain.
  - **Mentorship & Publications**: Mentored 1st place winner of the International AI Driving Olympics RL Contest (2021); co-author of paper published at 23rd ISMCR conference ([arXiv:2012.07461](https://arxiv.org/abs/2012.07461)).
  - **Biomedical & Neuroevolution**: MSc thesis on dynamic modeling of tumor cell cultures with artificial neural networks; molecular biology background in forensic biochemistry.

### 4.2 Strict Agile / Scrum Placement
- **Certified SAFe® 5.0 Scaled Agile Scrum Master** credential MUST be strictly placed under **Education & Certifications**.
- It MUST NOT pollute the primary hero bio or main career title.

### 4.3 No PDF CV Download Links
- All CV information is rendered 100% inline directly in HTML/Markdown.
- Downloadable PDF links or buttons (e.g., "Download CV PDF") are strictly omitted to maintain focus on standard web content.

### 4.4 Clean Project Cards
- Project cards omit redundant action buttons like "Explore on GitHub →".
- Projects feature clean card presentation with direct project titles and descriptions.

---

## 5. Ingestion & Build Workflow

```mermaid
flowchart TD
    A[Push to main/master] --> B[GitHub Actions Runner: ubuntu-latest]
    B --> C[Step 1: Setup Python 3.10]
    C --> D[Step 2: Run scripts/convert_notebooks.py]
    D -->|Reads _notebooks/*.ipynb| E[Extract Markdown, Code, & Base64 Images]
    E -->|Writes assets/images/posts/| F[Save Extracted Images]
    E -->|Writes _posts/*.md| G[Generate Post Markdown Files]
    G --> H[Step 3: Setup Ruby 3.3 & Install Gems]
    H --> I[Step 4: Configure Pages & Build Jekyll Site]
    I --> J[Step 5: Upload Pages Artifact]
    J --> K[Deployment Job: Deploy Artifact to GitHub Pages]
```

### 5.1 Verbatim CV Source (`raw/cv_verbatim.md`)
- `raw/cv_verbatim.md` serves as the authoritative source of truth for CV data.
- `_pages/cv.md` contains the markdown content matching this source to guarantee accuracy.

### 5.2 Automated Notebook Conversion Pipeline (`scripts/convert_notebooks.py`)
- **Input Directory**: `_notebooks/*.ipynb`
- **Output Directories**: `_posts/*.md` and `assets/images/posts/`
- **Extraction Rules**:
  1. Frontmatter detection in the first Markdown cell or auto-generation of Jekyll YAML headers.
  2. Markdown cells preserved as standard text.
  3. Code cells wrapped in syntax-highlighted ` ```python ` blocks.
  4. Base64 encoded outputs (`image/png`, `image/jpeg`) extracted, decoded, written to `assets/images/posts/<notebook>-img-<N>.<ext>`, and linked as markdown inline images `![Title](/assets/images/posts/<filename>)`.

### 5.3 CI/CD GitHub Actions Workflow (`.github/workflows/deploy.yml`)
- **Triggers**: Push to `main` or `master` branch, or manual execution (`workflow_dispatch`).
- **Permissions**: `contents: read`, `pages: write`, `id-token: write`.
- **Environment**: `ubuntu-latest`.
- **Build Execution Steps**:
  1. Checkout repository (`actions/checkout@v4`).
  2. Setup Python 3.10 (`actions/setup-python@v5`).
  3. Execute `python scripts/convert_notebooks.py`.
  4. Setup Ruby 3.3 (`ruby/setup-ruby@v1`) with bundler cache enabled.
  5. Run `bundle install`.
  6. Configure GitHub Pages (`actions/configure-pages@v5`).
  7. Run `bundle exec jekyll build --baseurl "<base_path>"` with `JEKYLL_ENV=production`.
  8. Upload build artifact (`actions/upload-pages-artifact@v3`).
- **Deploy Execution Steps**:
  1. Download artifact and deploy to GitHub Pages (`actions/deploy-pages@v4`).
