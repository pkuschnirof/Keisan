# Decisions

Decisions the code does not express by itself, with the reasoning that produced them. A decision
that turns out wrong gets a new entry superseding it rather than an edit, so what was believed at
the time stays legible.

---

## 2026-12-12 — Money and quantities are integer units at a declared scale, rounded half to even

**Decided.** No floating point anywhere on the evaluation path. A value is an integer count of
units at the scale the model declares; products and quotients go through `BigInt` and round half to
even at one declared place.

**Why not doubles.** `(a + b) + c` and `a + (b + c)` are not the same double. An engine on doubles
therefore has a value that depends on the order in which a sum was accumulated — which is exactly
the dependence on traversal the whole design exists to remove. The conformance harness would catch
it, in the last digit, on a model large enough that nobody could tell which run was right.

**Why not a decimal library.** `quantity * rate` has to be exact, and a quantity can be large
enough that the product leaves the safe integer range of a double. `BigInt` does the multiplication
exactly and only the final amount, which is small, comes back. A library would do the same with a
dependency, and the engine has none.

**Why half to even rather than half up.** Half up drifts upward: across a model of thousands of
cells where many values sit on a tie, every tie moves the same way and the total is wrong in one
direction. Half to even splits the ties and the drift cancels. The cost is that the rule surprises
people the first time they see `ROUND(2.5, 0)` give `2`, which is why it is stated here and tested
by name.

**Where it lives.** `apps/api/src/decimal.js`, with every rounding in the engine going through
`divideRounded` so there is one place the rule can be read.

---

## 2026-12-12 — Where the graph leaves the order free, the tie-break is sheet, then row, then column

**Decided.** When several cells are ready to be evaluated, the canonical order takes them in
reading order of the sheet.

**Why a tie-break at all.** The dependency graph constrains the order only where there is a
dependency. On a model with independent branches there are many valid orders — on one nine-cell
test model the harness sees over fifty distinct ones in two hundred draws. Without a declared
tie-break the engine's order would come from the iteration order of a map, which is an
implementation detail that changes when the code changes.

**Why this one.** It is arbitrary. Any total order would do. What matters is that it is the same
one every time, and that a reader can predict it: reading order is the order somebody looking at
the sheet would guess.

**The check that keeps it honest.** `evaluateInEveryOrder` evaluates the model under hundreds of
*other* valid orders and compares the whole value set. If the result ever depends on the
tie-break, that run fails and names the cell.

---

## 2026-12-12 — An error is a value that propagates, not an exception that unwinds

**Decided.** `#DIV/0!`, `#VALUE!`, `#REF!`, `#NAME?`, `#NUM!` and `#CYCLE!` are cell values. A
function receiving one returns one; a sum over a range containing one is one.

**Why not throw.** A model of ten thousand cells with one bad cell is a model you still need to
see. An exception on the evaluation path would stop the pass at the first problem and report
nothing about the other nine thousand nine hundred and ninety-nine, which is the opposite of
useful when the question is *which* cells are wrong.

**What is still refused outright.** A formula that does not parse, a model whose cells do not
translate, a name that resolves to nothing addressable. Those are load failures, because they are
properties of the model rather than of a value, and a model that half-loads leaves a hole for
whoever writes to it to find.

**The one that is deliberately not a load failure.** A reference to a sheet that does not exist is
`#REF!` rather than a refused load. It is a value-level fact — the cell has no value — and the
model is otherwise sound; a later edit can create the sheet. Early on this returned *blank*, which
is wrong in the way the engine is built not to be: blank is zero in arithmetic, so a mistyped sheet
name produced a plausible number instead of an error. It is now a case with a name in the suite.

---

## 2026-12-12 — A circular reference is reported as its component, and the rest of the model still evaluates

**Decided.** Circular references are found with Tarjan's strongly connected components. Every cell
in a non-trivial component, and any cell that reads itself, takes `#CYCLE!`; everything outside is
evaluated normally.

**The three options.**

| Option | What happens | Why not |
| --- | --- | --- |
| **Report the component, evaluate the rest** | Cells in the loop are `#CYCLE!`, the model is otherwise answered | *Chosen* |
| Refuse the whole model | A load failure | One loop in a corner makes ten thousand sound cells unavailable, and the loop is usually the thing being debugged |
| Iterate to a fixed point | The loop converges, or stops at a cap | A real answer for some models, and a different project: it needs a declared tolerance, a declared iteration cap, and a definition of what the value *is* when it stops. Until that semantics is defined, an iterated value would be a number nobody could check |

**Why components rather than a cycle walk.** A component names exactly the cells that are mutually
dependent. A depth-first walk that stops at the first back-edge reports *a* cycle, which is one
path through the loop and depends on where the walk started — so two runs would describe the same
problem differently.

**Downstream is left to the error-value rule.** A cell reading a `#CYCLE!` inherits it the way it
inherits any error, so there is no second mechanism deciding what "reachable from a loop" means.

**Iterative, not recursive.** Tarjan here keeps its own stack. A chain four thousand cells deep is
in the suite precisely because the recursive form dies on it.

---

## 2026-12-12 — A range depends on every cell inside it, blank or not

**Decided.** `SUM(A1:A100)` depends on all one hundred cells, including the ones nobody has
written.

**Why.** Writing to a blank cell inside the range has to make the sum out of date. If the
dependency set were only the cells that exist, the first write to a blank cell inside a range would
be invisible to whatever reads that range — and invisible in the worst way, since the sum would
keep its old value and look fine.

**What it costs.** The dependency set of a formula over a wide range is wide: `edges per cell` on
the shipped models sits around 2.1, and on the generated ones around 2.7. That figure is reported
by `npm run baseline` rather than left to be discovered.

---

## 2026-12-12 — Volatility is declared in the function table, and a volatile cell has no incoming edge

**Decided.** A function that depends on the pass rather than on a cell is marked `volatile: true`
in the registry. `GENERATION()` is the only one.

**Why it needs declaring.** Its value changes between passes with no cell having changed, so
nothing in the graph marks it out of date. A graph edge would be a lie: it depends on no cell.
Keeping the list in the registry means it is a list somebody can read — and the suite asserts the
list, so adding a volatile function without noticing fails a test by name.

**Why `GENERATION()` and not a clock.** A clock would make a pass irreproducible, and every
conformance comparison in this repository rests on a pass being reproducible. The generation is a
counter the caller passes in: volatile across passes, identical within one. The suite checks both
halves — that two passes differ, and that only the volatile cell and what reads it differ.
