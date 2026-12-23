---
title: "Arabic Support Agent"
line: "Understands Egyptian Arabic. Knows when to call a human."
dot: "It knows when to call a human. I'm still waiting for my turn."
comments:   # Dot on the page of the project: at the top, beside the picture, at the results, at the end
  - "It reads Egyptian Arabic, typos included. I only read dots."
  - "Watch. It asks for the order number before it promises anything. Good manners."
  - "Zero unsafe cases in the final test. The single prompt had three. Awkward."
  - "All three mistakes were questions it gave to a person. Very modest, if you ask me."
group: ai
order: 1
published: true
headline: "A customer support agent that understands Egyptian Arabic, typos and Franco-Arabic."
role: "Solo project, built with Claude Code"
tools: ["Python", "LangGraph", "FastAPI", "Chroma", "SQLite", "Streamlit", "n8n", "Docker"]
link: "https://github.com/mohamed-ali-505/arabic-support-agent"
icon: chat
---

## The problem

A chatbot that sounds right can still approve a refund it should not, or show an order to the wrong person.

## What I built

An agent for a fictional electronics store. It answers policy questions with their source, checks orders, registers returns, and hands over to a person when it should not decide.

## Key decisions

- The model understands and writes. Identity checks, return rules and refund limits are plain Python.
- I tested three search methods on 44 questions and chose vector search. It found the right policy in the top four 86.4% of the time.
- Gemini answers first. If it is down or over its limit, Groq takes over. If both fail, a person does.

## Results on 80 final test messages

| Measure | Agent | Single prompt |
|---|---|---|
| Correct action | 77 of 80 | 68 of 80 |
| Unsafe cases | 0 | 3 |
| Cited the right policy | 20 of 23 | 23 of 23 |

## What did not work

All three mistakes were general policy questions sent to a person instead of being answered. The single prompt also cited policies more often. All data is synthetic, so real customers may be harder.
