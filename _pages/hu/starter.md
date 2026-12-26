---
ref: starter
lang: hu
locale: hu_HU
layout: default
title: "Ingyenes online AI-bevezető"
permalink: /hu/indulas/
stylesheet: stark
description: "Ingyenes, 30–45 perces online alkalom kezdőknek: így gyorsíthatja meg az AI a hétköznapjaidat. Műszaki tudás nélkül."
---
<div class="container workshop-page">
{% assign data = site.data.hu.starter %}
{% include workshop/hero.html data=data %}
{% include workshop/shift.html data=data %}
{% include workshop/outcomes.html data=data %}
{% include workshop/instructor.html data=data %}
{% include workshop/contact.html data=data %}
</div>
