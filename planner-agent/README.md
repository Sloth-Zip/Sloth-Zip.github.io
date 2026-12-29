# Planner Agent

A personal planner you talk to. Give it a goal and it creates the tasks, spreads them over days and builds a timetable.

**[Live demo](https://sloth-zip.github.io/planner-agent/)**

## Features

- Progress ring, task count, time left and a day streak
- Week view, automatic timetable and calendar (.ics) export
- Focus timer, voice typing (where the browser supports it), light and dark themes
- Ready-made study plans from a goal, with no key needed
- Tasks at set times with reminders while the page is open, one-tap catch up and Undo
- Remembers facts you tell it, and can search the web while planning (with a key)

## How the agent works

1. Your message goes to a Gemini model along with its tools: add, list, update, delete, plan a day, catch up, remember, forget and web search.
2. The model picks a tool. The page runs it on your task list and sends the result back.
3. This repeats until the model answers in words (at most 8 rounds).

## Using it

- Without a key it understands simple commands: `learn pointers in 7 days`, `done 2`, `plan my day from 17:00`.
- With your own [Gemini API key](https://aistudio.google.com/apikey) (Settings) you can talk normally.
- Tasks are saved in your browser. With a key, messages and tasks are sent to Google to be answered.

## Run the tests

```
node tests.js
```
