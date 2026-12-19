---
ref: cv
lang: hu
locale: hu_HU
layout: default
title: Önéletrajz
permalink: /hu/cv/
stylesheet: stark
description: Gór Csaba önéletrajza — Senior Machine Learning Engineer és AI-kutató.
---

<div class="container page-container">
  <header class="cv-intro">
    <div class="cv-intro-identity">
      <img class="cv-avatar" src="{{ '/assets/img/csaba.jpg' | relative_url }}" alt="Gór Csaba" width="84" height="98" decoding="async">
      <div>
        <h1 class="cv-name">Gór Csaba</h1>
        <p class="cv-tagline">Senior Machine Learning Engineer, AI-kutató és workshop-oktató</p>
      </div>
    </div>
    <div class="cv-contact">
      <a href="mailto:{{ site.email }}">{{ site.email }}</a>
      <span class="meta-sep" aria-hidden="true">·</span>
      <span>{{ site.location }}</span>
      <span class="meta-sep" aria-hidden="true">·</span>
      <a href="https://github.com/{{ site.github_username }}" target="_blank" rel="noopener">github.com/{{ site.github_username }}</a>
      <span class="meta-sep" aria-hidden="true">·</span>
      <a href="{{ '/hu/about/' | relative_url }}">Rólam</a>
    </div>
  </header>

  <section class="cv-section cv-tldr">
    <h2 class="cv-section-title">Rólam</h2>
    <blockquote class="about-callout">
      Én vagyok az az AI-s srác a csapatban, aki mindig képben van a legfrissebb arXiv-cikkekkel, mindig kíváncsi a legújabb ötletedre, és be nem áll a szája a legújabb módszerekről, amiket ki kéne próbálnunk. Imádok tanítani és mentorálni, és ugyanígy szeretek tanulni és mentorálva lenni.
    </blockquote>
  </section>

  <section class="cv-section">
    <h2 class="cv-section-title">Szakmai tapasztalat</h2>
    <div class="timeline">
      <article class="timeline-item">
        <div class="timeline-head">
          <h3 class="timeline-role">Senior Machine Learning Engineer és kutató</h3>
          <span class="timeline-date">2023 – jelenleg</span>
        </div>
        <p class="timeline-org">Turbine Ltd. <span>· Budapest, HUN</span></p>
        <ul class="timeline-bullets">
          <li>Több Virtual Lab projekten dolgoztam: célpontazonosítás, klinikai pozicionálás, ADC-modellezés.</li>
          <li>Részt vettem a Virtual Cell Model nagy architekturális fordulataiban.</li>
          <li>End-to-end ML-munka: adatbetöltés, pipeline-fejlesztés, modelltanítás, kiértékelés és átadás.</li>
          <li>Szakértelmet szereztem az orvosbiológiai területen.</li>
        </ul>
      </article>

      <article class="timeline-item">
        <div class="timeline-head">
          <h3 class="timeline-role">Senior Deep Learning Engineer</h3>
          <span class="timeline-date">2018. feb. – 2023</span>
        </div>
        <p class="timeline-org">Continental Deep Machine Learning Competence Center <span>· Budapest, HUN</span></p>
        <ul class="timeline-bullets">
          <li><strong>2021–2023:</strong> Senior Deep Learning Engineer egy CNN-csapatban. Egy előre néző okoskamera-rendszer AI-/gépilátás-komponensének fejlesztéséért feleltem. Szerveztem és felügyeltem az IP Sprinteket, amelyekben kockázatosabb innovációs ötleteket vizsgáltunk.</li>
          <li><strong>2020–2023:</strong> Szakdolgozatok témavezetése és gyakornokok mentorálása. Mentoráltam azt a hallgatót, aki 2021-ben első helyen végzett a nemzetközi AI Driving Olympics megerősítéses tanulási versenyén. Az ebből készült cikket bemutattuk a 23. ISMCR konferencián, és lektorált folyóiratban jelent meg (<a href="https://arxiv.org/abs/2012.07461" target="_blank" rel="noopener">arXiv:2012.07461</a>).</li>
          <li><strong>2018–2021:</strong> A gépi látás legkorszerűbb deep learning módszereinek követése. Szabadalmi bejelentés saját kulcspont-detektálási munkára. A cél deep learning gyorsító hardverre végzett optimalizálás 2,5-szeres futásidő-javulást és 15%-os pontosságnövekedést hozott.</li>
        </ul>
      </article>

      <article class="timeline-item">
        <div class="timeline-head">
          <h3 class="timeline-role">Molekuláris biológus</h3>
          <span class="timeline-date">2014. márc. – 2018. feb.</span>
        </div>
        <p class="timeline-org">Nemzeti Adó- és Vámhivatal Szakértői Intézete <span>· Budapest, HUN</span></p>
        <ul class="timeline-bullets">
          <li>DNS-alapú igazságügyi analitikai módszerek fejlesztése a biokémiai laboratórium számára. DNS-ujjlenyomat alapú dohányfajta-azonosítási módszer kutatása és bevezetése.</li>
          <li>Az intézet spektrográfiai adatbázisainak feldolgozása. Módszer fejlesztése gyümölcspárlatok etanoltartalmának biológiai (faj szerinti) eredetének meghatározására izotóparány-jellemzők alapján (NMR, IR-MS).</li>
          <li>Biológiai és kémiai mintafeldolgozási munkafolyamatok koordinálása.</li>
        </ul>
      </article>
    </div>
  </section>

  <section class="cv-section">
    <h2 class="cv-section-title">Technikai készségek</h2>
    <div class="skills-grid">
      {% assign skills = "Python:4,TensorFlow:5,PyTorch:5,NumPy:5,OpenCV:4,Docker:3,Tudományos kommunikáció:4,Scaled Agile:4" | split: "," %}
      {% for item in skills %}
        {% assign parts = item | split: ":" %}
        {% assign skill_name = parts[0] %}
        {% assign rating = parts[1] | plus: 0 %}
        <div class="skill-row">
          <div class="skill-head">
            <span class="skill-name">{{ skill_name }}</span>
            <span class="skill-score">{{ rating }}/5</span>
          </div>
          <div class="skill-bars" role="img" aria-label="{{ skill_name }}: {{ rating }} / 5">
            {% for i in (1..5) %}
              <span class="skill-seg{% if i <= rating %} is-filled{% endif %}"></span>
            {% endfor %}
          </div>
        </div>
      {% endfor %}
    </div>
  </section>

  <section class="cv-section">
    <h2 class="cv-section-title">Erősségek</h2>
    <div class="strengths-group">
      <div>
        <p class="strengths-label">Szakmai és technikai</p>
        <div class="pill-row">
          <span class="pill">Deep Learning</span>
          <span class="pill">Megerősítéses tanulás</span>
          <span class="pill">Evolúciós algoritmusok</span>
          <span class="pill">Linux</span>
          <span class="pill">Mentorálás</span>
          <span class="pill">Kritikai gondolkodás</span>
          <span class="pill">Tudomány</span>
          <span class="pill">Molekuláris biológia</span>
          <span class="pill">Agile</span>
        </div>
      </div>
      <div class="cv-personal">
        <p class="strengths-label">Személyes</p>
        <p class="cv-personal-prose">
          A munkán kívül háromgyermekes apa, lelkes hobbiszakács és gitáros vagyok. Nyitottnak és kreatívnak tartom magam – akkor vagyok igazán elememben, ha valami újat tanulhatok, vagy másokat is lelkesíthetek azzal, amin közösen dolgozunk.
        </p>
      </div>
    </div>
  </section>

  <section class="cv-section">
    <h2 class="cv-section-title">Tanulmányok és képesítések</h2>
    <div class="edu-grid">
      <article class="edu-card">
        <h3>Certified SAFe® 5.0 Scaled Agile</h3>
        <p class="edu-meta">Scrum Master · 2022</p>
      </article>
      <article class="edu-card">
        <h3>Biológus MSc</h3>
        <p class="edu-meta">Debreceni Egyetem, Természettudományi Kar · 2016</p>
        <p class="edu-thesis"><em>Szakdolgozat:</em> Tumorsejtkultúrák dinamikus modellezése mesterséges neurális hálókkal</p>
      </article>
    </div>
  </section>
</div>
