---
layout: default
title: Blog
permalink: /blog/
nav: true
nav_order: 3
---

<div class="blog-header">
  <h1>Blog Posts</h1>
  <p>Articles, deep learning experiments, arXiv summaries, and Jupyter notebook insights.</p>
</div>

<div class="posts-container">
  <ul class="post-list">
    {% for post in site.posts %}
      <li class="post-card">
        <span class="post-meta">{{ post.date | date: "%B %-d, %Y" }}</span>
        <h2>
          <a class="post-link" href="{{ post.url | relative_url }}">{{ post.title | escape }}</a>
        </h2>
        {% if post.tags %}
          <div class="post-tags">
            {% for tag in post.tags %}
              <span class="tag">#{{ tag }}</span>
            {% endfor %}
          </div>
        {% endif %}
        {% if post.excerpt %}
          <div class="post-excerpt">
            {{ post.excerpt | strip_html | truncatewords: 30 }}
          </div>
        {% endif %}
      </li>
    {% else %}
      <p>No blog posts found yet. Stay tuned!</p>
    {% endfor %}
  </ul>
</div>
