# How CampusHub handles an assignment

[Open the demo](https://campushub-visualdevops7355.insightfulcherry128.chatgpt.site/demo) · [Back to the project](../README.md)

Choose **Campus portal → Student → Assignments**. Submit an answer, switch to **Faculty** for the same student and save a mark. Switch back to **Student → Results**. Pick a different student to check that the mark belongs only to the first record.

## Where the data goes

```mermaid
flowchart TD
  A["Assignment form"] --> B{"Running mode"}
  B -->|Public demo| C["Browser storage"]
  B -->|Local server| D["Node.js session"]
  B -->|Signed in| E["Worker and assigned role"]
  D --> F["Shared validation and SQL"]
  E --> F
  F --> G["SQLite locally or D1 online"]
```

The visual flow is the same in each mode. The [public simulator](../scripts/preview.js) works entirely inside the browser. To trace a real database write locally, use Node.js 24 or newer and run `npm run protected`. Keep the temporary terminal credentials private.

## Follow the code

1. [The interface](../public/app.js) collects the answer and assignment ID. The submit handler calls `request()` with the action and the current workspace context.
2. [The local server](../server.js) reads a session cookie. [The hosted Worker](../hosted/worker.js) looks up the signed-in identity and assigned role. The submitted context helps detect a stale tab. The server decides which student record can change.
3. [The shared module](../core.js) checks the role, validates the answer and calls a parameterised SQL statement. The assignment must still be open on the current date in India.
4. The database uses `(task, student)` as a composite primary key. A second submission updates the same row while its score is null. Grading locks the answer, including when the score is zero.
5. The server returns refreshed state. A left join keeps assignments visible even before a student submits an answer. The Results page averages graded work only.

## Check the edge cases

| Try this | Expected behaviour | Test |
| --- | --- | --- |
| Submit as one student and inspect another | Each sees their own work | [Workflows](../test/workflows.test.js) |
| Grade an answer and try resubmitting | The server rejects the change | [Workflows](../test/workflows.test.js) |
| Select a different record as a restricted learner | The assignment stays tied to the learner | [Local authentication](../test/lab.test.js) |
| Open the live demo as a visitor | Only sample data is available | [Built site](../test/artifact.test.js) |
| Request the hosted backup as a student | The server denies access | [Hosted permissions](../test/hosted.test.js) |

Run `npm test` from the project root. The hosted tests use a local database adapter and simulated provider responses. They do not contact a payment or email service.
