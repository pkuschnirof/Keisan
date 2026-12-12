# Models and profiles

Two JSON files decide what an instance is. Nothing under `apps/api/src` reads either for anything
domain-specific.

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
    "Assumptions": {
      "cells": {
        "A2": "monthly growth",
        "B2": 0.035
      }
    },
    "Forecast": {
      "cells": {
        "B2": "=BaseUnits",
        "B3": "=ROUND(B2 * (1 + Growth), 0)"
      }
    }
  }
}
```

`name` must match `^[A-Za-z_][A-Za-z0-9_]{0,63}$`. `scale` is how many decimal digits every value
in the model carries, from 0 to 18, defaulting to 6; it is per model because a plan in whole units
and a forecast in fractions of a cent are not the same model.

A cell key is a reference on its own sheet: `B3`, not `Forecast!B3`. A key qualified with another
sheet fails the load rather than writing somewhere surprising.

A cell's source is a formula when it starts with `=`. Otherwise it is a literal: a number (read
exactly, never through a float), text, a boolean, or `null` for blank.

`names` point at one cell or one range. A name whose sheet does not exist fails the load.

## What the loader refuses

- a name or sheet name outside its pattern
- a scale outside 0..18
- a model with no sheets
- a cell key that is not a reference, or one qualified with another sheet
- a formula that does not parse — the failure names the cell
- a declared name that does not resolve to one cell or one range
- a name declared twice

What it does *not* refuse is a formula referring to a sheet that does not exist: that cell is
`#REF!`. See the decision record for why.

## A profile

```json
{
  "name": "forecast",
  "model": "retail-forecast",
  "port": 4300,
  "conformance": { "orders": 200, "seed": 20261212 },
  "generated": { "seed": 20261212, "sheets": 4, "rows": 40, "columns": 6, "cycles": 1 }
}
```

`model` names a file in `models/`. `conformance` is the default for `npm run conform`, and
`generated` the shape the generator builds when a command wants a model larger than the shipped
ones.

Every command takes `--profile=<name>`. The two shipped profiles, `forecast` and `capacity`, run
the same engine over different models, scales and volumes.

## The generated model

`apps/api/src/generator/model.js` builds a model from a seed: the same seed gives the same model,
so a figure is reproduced without shipping a workbook. It generates the shapes worth measuring
rather than comfortable ones — long chains down a column, wide fan-in through ranges, cross-sheet
reads between layers, branches whose condition reads a computed cell, and a circular reference when
asked for one.

```
npm run baseline                       # the shipped model, then generated ones against their size
npm run conform -- --generated=no      # the shipped model only
npm run conform -- --orders=500
```

## Adding a domain

1. Write `models/<name>.json`.
2. Write `profiles/<name>.json` pointing at it.
3. Run `npm run conform -- --profile=<name>`.

No code changes.
