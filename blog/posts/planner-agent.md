A chatbot only replies. An agent can also **do** things. My [Planner Agent](/planner-agent/) has five tools:

- add a task
- list tasks
- change a task
- delete a task
- plan a day

## The loop

1. Your message goes to the model with a description of each tool.
2. The model answers with the name of a tool and its inputs.
3. My JavaScript checks the inputs and runs the tool on your task list.
4. The result goes back to the model.
5. This repeats until the model replies in words, with a limit of 8 rounds.

The limit matters, because without it a confused model could keep calling tools.

## Never trust the input

The model can send a date that does not exist or a task that lasts all week. The code checks every value before saving it:

```
date     must be a real day, or it becomes today
minutes  kept between 5 and 480
priority high, medium or low
```

## Without a key

The page still understands a few commands, such as `learn pointers in 7 days`. That path uses a fixed study plan and no AI at all.
