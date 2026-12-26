---
ref: about
lang: hu
locale: hu_HU
layout: default
title: Rólam
stylesheet: stark
permalink: /hu/about/
description: Senior Machine Learning Engineer és AI-kutató, mély neurális hálókra, gépi látásra és neuroevolúcióra szakosodva.
---

<section class="hero">
  <div class="container">
    <div class="hero-eyebrow">
      <span class="hero-eyebrow-dot" aria-hidden="true"></span>
      <span>Gépi tanulás és AI-kutatás · Budapest</span>
    </div>
    <h1 class="hero-title">Gór Csaba</h1>
    <p class="hero-role">Senior Machine Learning Engineer és AI-kutató</p>
    <p class="hero-bio">
      Én vagyok az az AI-s srác a csapatban, aki mindig képben van a legfrissebb arXiv-cikkekkel, mindig kíváncsi a legújabb ötletedre, és be nem áll a szája a legújabb módszerekről, amiket ki kéne próbálnunk. Imádok tanítani és mentorálni, és ugyanígy szeretek tanulni és mentorálva lenni.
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
      <a class="btn btn-primary" href="{{ '/hu/cv/' | relative_url }}">Önéletrajz megtekintése</a>
      <a class="btn btn-secondary" href="{{ '/hu/lab/' | relative_url }}">Projektek</a>
    </div>
  </div>
</section>

<section class="home-section">
  <div class="container">
    <div class="section-header">
      <h2 class="section-title">Kutatási és mérnöki fókusz</h2>
    </div>
    <div class="pill-row">
      <span class="pill">Mély neurális hálók</span>
      <span class="pill">Gépi látás</span>
      <span class="pill">Mély megerősítéses tanulás</span>
      <span class="pill">Neuroevolúció</span>
      <span class="pill">Virtuális sejtmodellezés</span>
      <span class="pill">Orvosbiológiai ML</span>
      <span class="pill">Nyílt forrású AI-eszközök</span>
    </div>
  </div>
</section>

<section class="home-section">
  <div class="container">
    <div class="section-header">
      <h2 class="section-title">Szakmai kiemelések</h2>
      <a class="section-more" href="{{ '/hu/cv/' | relative_url }}">Teljes önéletrajz →</a>
    </div>
    <div class="highlights-grid">
      <article class="highlight-card">
        <div class="highlight-top">
          <h3 class="highlight-company">Turbine Ltd.</h3>
          <span class="highlight-period">2023 – jelenleg</span>
        </div>
        <p class="highlight-role">Senior Machine Learning Engineer és kutató</p>
        <p class="highlight-desc">
          Több Virtual Lab projekten dolgozom, többek között célpontazonosításon, klinikai pozicionáláson és ADC-modellezésen. Részt veszek a Virtual Cell Model nagy architekturális fordulataiban, és end-to-end ML-mérnöki munkát végzek az orvosbiológiai területen.
        </p>
        <div class="metrics-row">
          <span class="metric-chip">Virtuális sejtmodellek</span>
          <span class="metric-chip">Célpontazonosítás</span>
          <span class="metric-chip">ADC-modellezés</span>
        </div>
      </article>

      <article class="highlight-card">
        <div class="highlight-top">
          <h3 class="highlight-company">Continental Deep ML Competence Center</h3>
          <span class="highlight-period">2018 – 2023</span>
        </div>
        <p class="highlight-role">Senior Deep Learning Engineer</p>
        <p class="highlight-desc">
          Az előre néző okoskamera-rendszerek AI- és gépilátás-komponenseinek fejlesztését vezettem. Társfeltaláló vagyok egy kulcspont-detektálási szabadalomban, és mentoráltam a 2021-es AI Driving Olympics RL-verseny első helyezettjét (<a href="https://arxiv.org/abs/2012.07461" target="_blank" rel="noopener">arXiv:2012.07461</a>).
        </p>
        <div class="metrics-row">
          <span class="metric-chip">2,5× gyorsabb futás</span>
          <span class="metric-chip">+15% pontosság</span>
          <span class="metric-chip">1. hely, AIDO '21</span>
        </div>
      </article>
    </div>
  </div>
</section>

<section class="home-section">
  <div class="container">
    <div class="section-header">
      <h2 class="section-title">Kiemelt AI-projektek</h2>
      <a class="section-more" href="{{ '/hu/lab/' | relative_url }}">Összes projekt →</a>
    </div>
    <div class="projects-grid">
      <article class="project-card">
        <div class="project-card-head">
          <h3><a href="https://github.com/csxeba/trickster" target="_blank" rel="noopener">Trickster</a></h3>
          <span class="project-repo-slug">csxeba/trickster</span>
        </div>
        <p>Mély megerősítéses tanulási (deep RL) agentek referencia-implementációi TensorFlow 2.x-ben.</p>
        <div class="project-tags">
          <span class="tag">TensorFlow 2</span>
          <span class="tag">Megerősítéses tanulás</span>
        </div>
      </article>

      <article class="project-card">
        <div class="project-card-head">
          <h3><a href="/lab/evolute/">Evolute</a></h3>
          <span class="project-repo-slug">csxeba/evolute</span>
        </div>
        <p>Rugalmas, könnyen használható evolúciós algoritmus-eszköztár, neuroevolúciós felhasználásra kihegyezve.</p>
        <div class="project-tags">
          <span class="tag">Neuroevolúció</span>
          <span class="tag">Python</span>
        </div>
      </article>

      <article class="project-card">
        <div class="project-card-head">
          <h3><a href="/lab/brainforge/">Brainforge</a></h3>
          <span class="project-repo-slug">csxeba/brainforge</span>
        </div>
        <p>Nyílt forrású deep learning könyvtár explicit deriváltakkal, tisztán Pythonban és NumPy-jal.</p>
        <div class="project-tags">
          <span class="tag">NumPy</span>
          <span class="tag">Deep Learning</span>
        </div>
      </article>
    </div>
  </div>
</section>
