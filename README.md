# Keisan

A calculation engine over a dependency graph. Cells, formulas, ranges, declared names and
cross-sheet references; the model is not code, it is declarative data, and the engine is the same
whatever the model is about. One instance per model, the domain in a profile.

Nothing under `apps/api/src` reads the domain. Adding one is a model file and a profile, both JSON.

```
npm install
npm test              # the engine: 115 tests
npm run test:web      # the console view model: 10 tests
npm run evaluate      # evaluate the profile model and print it
npm run explain       # why a cell holds its value, and what an edit to it reaches
npm run conform       # evaluate under many valid orders and compare the results
npm run baseline      # what a pass costs, and what one edit costs
npm run serve         # the HTTP surface on :4300
npm run dev:web       # the console on :5390
```

## The fact everything else follows from

**A cell's value has to be a property of the model, not of the traversal.**

A dependency graph admits many orders in which every cell comes after everything it reads. If the
engine's answer depends on which of them it happened to take, then nothing downstream is
checkable: two runs can disagree and both look right. So the engine is built so that the order
cannot matter, and the suite holds it to that by evaluating the same model under hundreds of
different valid orders and comparing the whole value set.

Two things have to be true for that, and both shape the codebase:

1. **The arithmetic cannot be floating point.** `a + b + c` in one association is not `a + b + c`
   in another, so an engine on doubles has a value that depends on the order of accumulation.
   Money and quantities are integer counts of units at a scale the model declares, multiplied and
   divided in `BigInt`, rounded **half to even at one declared place**. Rounding half up drifts
   upward across a model of thousands of cells; rounding at each step of an expression instead of
   where it is declared makes the result depend on the shape of the tree.

2. **The order has to be defined where the graph leaves it free.** When two cells are both ready,
   the canonical order takes them by sheet, then row, then column. That tie-break is arbitrary, and
   it is arbitrary *identically every time*, which is the property that matters.

## What is in here

| Piece | Where |
| --- | --- |
| Fixed-point decimal on `BigInt`, half-to-even at a declared scale | `apps/api/src/decimal.js` |
| Addresses, ranges, absolute and relative axes, A1 notation | `apps/api/src/address.js` |
| Cell values: number, text, boolean, blank, and error as a value | `apps/api/src/values.js` |
| Tokeniser and precedence-climbing parser | `apps/api/src/lexer.js`, `parser.js` |
| Frozen AST with a format that reparses to the same tree | `apps/api/src/ast.js` |
| Function registry: arity and volatility declared in one table | `apps/api/src/functions/` |
| Model: sheets, cells, declared names, and the loader that validates them | `apps/api/src/model/` |
| Dependency extraction from the tree, not from the text | `apps/api/src/graph/dependencies.js` |
| The graph, strongly connected components, circular-reference detection | `apps/api/src/graph/graph.js` |
| Canonical and shuffled evaluation orders, and a check that an order is valid | `apps/api/src/graph/order.js` |
| Evaluation, provenance, and the conformance harness | `apps/api/src/evaluate/` |
| Edits, with the cells they moved reported | `apps/api/src/edit/cellEdit.js` |
| Seeded model generator | `apps/api/src/generator/model.js` |
| HTTP surface | `apps/api/src/http/` |
| Console: sheets, why a cell, dependencies, conformance | `apps/web/` |

## A model

```json
{
  "name": "retail_forecast",
  "scale": 6,
  "names": {
    "Growth": "Assumptions!B2",
    "NetColumn": "Forecast!E2:E13"
  },
  "sheets": {
    "Assumptions": { "cells": { "A2": "monthly growth", "B2": 0.035 } },
    "Forecast": { "cells": { "B3": "=ROUND(B2 * (1 + Growth), 0)" } },
    "Summary": { "cells": { "B1": "=SUM(NetColumn)" } }
  }
}
```

A cell holds a formula when its source starts with `=`; anything else is a literal. A declared name
points at one cell or one range. `scale` is how many decimal digits the model carries, and it is
per model because a plan in whole units and a forecast in fractions of a cent are not the same
model.

Two shipped models, `retail-forecast` (95 cells at scale 6) and `capacity-plan` (106 cells at
scale 4), exercise the same engine over different domains.

## Errors are values

A formula that cannot produce a number produces `#DIV/0!`, `#VALUE!`, `#REF!`, `#NAME?`, `#NUM!` or
`#CYCLE!`, and that value propagates through whatever reads it. It is not an exception, because one
bad cell must not stop the rest of the model from being evaluated — and a model of ten thousand
cells where one is wrong is a model you still need to see.

A circular reference is reported as **the set of cells it actually involves**, found by strongly
connected components, and the rest of the model still evaluates. The cells in the loop hold
`#CYCLE!` naming the member the report keys on, and anything downstream inherits it the way it
inherits any other error value.

## How conformance is checked

By evaluating, not by sampling. `evaluateInEveryOrder` takes a model, evaluates it in the canonical
order, then in as many seeded shuffles of a valid order as asked for, and compares the **whole
value set** of each against the first — reporting the cells that differed and the order that
produced them, so a disagreement is reproduced rather than described.

Each shuffled order is itself checked to be a valid order before it is used, because an order that
is not valid would produce a difference that says nothing about the engine.

```
$ npm run conform
declared: retail_forecast
  cells              95
  edges              197
  orders evaluated   201
  value fingerprint  e489f36480451641
  orders that disagreed 0
```

The suite runs 500 orders on a hand-built model with independent branches, 120 on each shipped
model, and 60 on a generated model of a thousand cells with two circular references in it.

## What a pass and an edit cost

`npm run baseline` reports counters rather than timings — the figures mean the same thing on any
machine:

```
a pass over a generated model, against its size
  sheets  cells   edges  evaluated  cycle cells  edges/cell
       1    259     674        246            3        2.60
       2    503    1345        489            3        2.67
       4    991    2687        975            3        2.71
       8   1967    5371       1947            3        2.73

what one edit costs
  cell                evaluated  changed  evaluated/changed
  Inputs!B1                 974      798               1.22
  Layer3!D5                 974       11              88.55
  Inputs!B4                 974      468               2.08
```

`evaluated` and `changed` are reported apart from each other because they are the two figures that
describe an edit, and the ratio between them is what moves as a model grows.

## The HTTP surface

| | |
| --- | --- |
| `GET /api/health` | model, scale, pass |
| `GET /api/model` | cells, formulas, edges, circular references, error cells |
| `GET /api/functions` | the function table with arity, and which are volatile |
| `GET /api/names` | the declared names |
| `GET /api/sheets`, `GET /api/sheets/:name` | a sheet with each cell's source and what it displays |
| `GET /api/cells/:key` | value, source, what it reads and what reads it |
| `GET /api/cells/:key/explain?depth=` | the chain back, plus the reach of an edit |
| `POST /api/cells/:key` | `{ "source": "=A1*2" }`; answers with evaluated and changed |
| `POST /api/recompute` | a new pass, which is what a volatile cell reads |
| `GET /api/conformance?orders=&seed=` | evaluate under many orders and compare |
| `GET /api/graph?limit=` | widest fan-in and fan-out: where an edit costs most |
| `GET /api/edits` | the edits of this session with both figures |

## Conventions

- **JavaScript ESM, no runtime dependencies in the engine.** No build step; `node --test` is the
  runner. The console is the only part with dependencies, and they are React and Vite.
- **Nothing is ignored silently.** A formula that does not parse fails the load naming the cell; a
  value the function table will not take is an error value, not a zero; a cell on a sheet nobody
  declared is `#REF!`, not blank. A silently wrong cell raises nothing anywhere else either.
- **Arity is declared in the registry**, not checked inside each implementation, so a call with the
  wrong number of arguments is refused in one place.
- **A frozen AST.** A formula is parsed once, at load; evaluation never re-reads text.
- **Errors carry a code**, and the HTTP edge maps codes to statuses in one table. An edit whose
  formula does not parse is a 422 and leaves the model as it was.

## Licence

Apache-2.0. See `LICENSE` and `NOTICE`.

Copyright 2026 Pablo Kuschniroff.
