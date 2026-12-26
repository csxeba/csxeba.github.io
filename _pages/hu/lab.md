---
ref: lab
lang: hu
locale: hu_HU
layout: page
title: Labor
permalink: /hu/lab/
stylesheet: stark
description: AI agentekkel készült játékok és nyílt forrású ML-projektek.
---

{% assign lab = site.data.lab %}{% if page.lang == "hu" %}{% assign lab = site.data.hu.lab %}{% endif %}{% assign t = site.data.i18n[page.lang] %}
<section id="games" class="lab-section">
  <h2>{{ t.built_with_agents }}</h2>
  <div class="lab-grid">
    {% for g in lab.games %}
    {% include game-card.html game=g %}
    {% endfor %}
  </div>
</section>

{% include lab/workshop-tech.html %}

<section id="ml-projects" class="lab-section">
  <h2>{{ t.lab_ml }}</h2>
  <div class="lab-grid">
    {% for p in lab.projects %}
    {% include project-card.html project=p %}
    {% endfor %}
  </div>
</section>
