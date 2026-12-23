---
title: "Customer Retention"
line: "Tells a shop which 50 customers to contact this week, and why."
dot: "It knows who is coming back. Hi again."
comments:   # Dot on the page of the project: at the top, beside the picture, at the results, at the end
  - "Fifty customers a week, and a reason for each one. No horoscopes involved."
  - "They line up by their chance of buying. I would be first. I love this shop."
  - "The winner was the simplest model. I am simple and round, so I feel seen."
  - "Every number in its summary is checked against the data first. Even the ones I like."
group: ai
order: 2
published: true
headline: "Tells a shop which customers to contact this week, and why."
role: "Solo project, built with Claude Code"
tools: ["Python", "scikit-learn", "SQL", "FastAPI", "Streamlit", "n8n", "Docker"]
link: "https://github.com/mohamed-ali-505/customer-retention-ai"
icon: bag
---

## The problem

A shop with thousands of customers cannot call all of them. It needs a short list.

## What I built

A model that estimates each customer's chance of buying in the next 90 days, combines it with their value, and prepares a weekly list of 50 with the main reasons. An n8n workflow runs it every Monday.

## Key decisions

- The model is tested on a later period it never saw, so the result is not a memory test.
- The simplest model won. The more complex ones were almost equal.
- AI writes the weekly summary, but every number in it is checked against the data first.

## Results on 5,248 customers

| | Model | "Bought recently" rule |
|---|---|---|
| ROC-AUC | 0.805 | 0.762 |
| Revenue from the top 20% | 72.6% | 59.7% |

## What did not work

Ranking by last year's spend did just as well on revenue (72.7%). The model adds the chance of buying and the reasons. It also underestimated the autumn season.
