---
layout: default
title: About
permalink: /about/
description: Senior Machine Learning Engineer & AI Researcher specializing in deep neural networks, computer vision, and neuroevolution.
---

<section class="hero">
  <div class="container">
    <div class="hero-eyebrow">
      <span class="hero-eyebrow-dot" aria-hidden="true"></span>
      <span>Machine Learning &amp; AI Research · Budapest</span>
    </div>
    <h1 class="hero-title">Csaba Gór</h1>
    <p class="hero-role">Senior Machine Learning Engineer &amp; AI Researcher</p>
    <p class="hero-bio">
      I am that AI guy in the team, who is always up-to-date with the latest papers on arXiv, always curious about what your new idea is and who won’t shut up about the latest methods we should try to use. I love to teach and mentor and I also thrive to learn and be mentored.
    </p>

    <div class="hero-meta">
      <a class="hero-meta-item" href="mailto:{{ site.email }}">
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>
        <span>{{ site.email }}</span>
      </a>
      <span class="hero-meta-item">
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>
        <span>{{ site.location }}</span>
      </span>
      <a class="hero-meta-item" href="https://github.com/{{ site.github_username }}" target="_blank" rel="noopener">
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4"/><path d="M9 18c-4.51 2-5-2-7-2"/></svg>
        <span>github.com/{{ site.github_username }}</span>
      </a>
    </div>

    <div class="hero-actions">
      <a class="btn btn-primary" href="{{ '/cv/' | relative_url }}">View Curriculum Vitae</a>
      <a class="btn btn-secondary" href="{{ '/projects/' | relative_url }}">Projects</a>
    </div>
  </div>
</section>

<section class="home-section">
  <div class="container">
    <div class="section-header">
      <h2 class="section-title">Research &amp; Engineering Focus</h2>
    </div>
    <div class="pill-row">
      <span class="pill">Deep Neural Networks</span>
      <span class="pill">Computer Vision</span>
      <span class="pill">Deep Reinforcement Learning</span>
      <span class="pill">Neuroevolution</span>
      <span class="pill">Virtual Cell Modeling</span>
      <span class="pill">Biomedical ML</span>
      <span class="pill">Open Source AI Tooling</span>
    </div>
  </div>
</section>

<section class="home-section">
  <div class="container">
    <div class="section-header">
      <h2 class="section-title">Professional Highlights</h2>
      <a class="section-more" href="{{ '/cv/' | relative_url }}">Full CV →</a>
    </div>
    <div class="highlights-grid">
      <article class="highlight-card">
        <div class="highlight-top">
          <h3 class="highlight-company">Turbine Ltd.</h3>
          <span class="highlight-period">2023 – Present</span>
        </div>
        <p class="highlight-role">Senior Machine Learning Engineer &amp; Researcher</p>
        <p class="highlight-desc">
          Working on multiple Virtual Lab Projects including target discovery, clinical positioning, and ADC modeling. Participating in major Virtual Cell Model architectural pivots and performing end-to-end ML engineering in the biomedical domain.
        </p>
        <div class="metrics-row">
          <span class="metric-chip">Virtual Cell Models</span>
          <span class="metric-chip">Target Discovery</span>
          <span class="metric-chip">ADC Modeling</span>
        </div>
      </article>

      <article class="highlight-card">
        <div class="highlight-top">
          <h3 class="highlight-company">Continental Deep ML Competence Center</h3>
          <span class="highlight-period">2018 – 2023</span>
        </div>
        <p class="highlight-role">Senior Deep Learning Engineer</p>
        <p class="highlight-desc">
          Led development of AI and Computer Vision components for front-facing smart camera systems. Co-inventor on patent for keypoint detection and mentored the 1st place winner in the 2021 AI Driving Olympics RL contest (<a href="https://arxiv.org/abs/2012.07461" target="_blank" rel="noopener">arXiv:2012.07461</a>).
        </p>
        <div class="metrics-row">
          <span class="metric-chip">2.5× runtime speedup</span>
          <span class="metric-chip">+15% accuracy</span>
          <span class="metric-chip">1st Place AIDO '21</span>
        </div>
      </article>
    </div>
  </div>
</section>

<section class="home-section">
  <div class="container">
    <div class="section-header">
      <h2 class="section-title">Featured AI Projects</h2>
      <a class="section-more" href="{{ '/projects/' | relative_url }}">All projects →</a>
    </div>
    <div class="projects-grid">
      <article class="project-card">
        <div class="project-card-head">
          <h3><a href="https://github.com/csxeba/trickster" target="_blank" rel="noopener">Trickster</a></h3>
          <span class="project-repo-slug">csxeba/trickster</span>
        </div>
        <p>Reference implementations of Deep Reinforcement Learning agents in TensorFlow 2.x.</p>
        <div class="project-tags">
          <span class="tag">TensorFlow 2</span>
          <span class="tag">Reinforcement Learning</span>
        </div>
      </article>

      <article class="project-card">
        <div class="project-card-head">
          <h3><a href="https://github.com/csxeba/evolute" target="_blank" rel="noopener">Evolute</a></h3>
          <span class="project-repo-slug">csxeba/evolute</span>
        </div>
        <p>Highly flexible and simple to use evolutionary algorithm toolbox with an emphasis on Neuroevolution usecases.</p>
        <div class="project-tags">
          <span class="tag">Neuroevolution</span>
          <span class="tag">Python</span>
        </div>
      </article>

      <article class="project-card">
        <div class="project-card-head">
          <h3><a href="https://github.com/csxeba/brainforge" target="_blank" rel="noopener">Brainforge</a></h3>
          <span class="project-repo-slug">csxeba/brainforge</span>
        </div>
        <p>Open source Deep Learning library with explicit derivatives implemented in pure Python and NumPy.</p>
        <div class="project-tags">
          <span class="tag">NumPy</span>
          <span class="tag">Deep Learning</span>
        </div>
      </article>
    </div>
  </div>
</section>
