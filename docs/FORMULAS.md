# The formula language

A cell holds a formula when its source starts with `=`. Anything else is a literal: a number, text,
a boolean, or `null` for blank.

## Operators, tightest binding last

| Binding | Operators | Groups |
| --- | --- | --- |
| 1 | `=` `<>` `<` `<=` `>` `>=` | left |
| 2 | `&` | left |
| 3 | `+` `-` | left |
| 4 | `*` `/` | left |
| 5 | unary `-` `+` | — |
| 6 | `^` | right |

`a ^ b ^ c` is `a ^ (b ^ c)`; everything else groups to the left. A trailing `%` is a division by
one hundred, so `5%` parses as `(5 / 100)`.

## References

| Written | Means |
| --- | --- |
| `A1` | cell A1 of the sheet the formula lives on |
| `Sales!A1` | cell A1 of sheet Sales |
| `'Second quarter'!A1` | a sheet whose name needs quoting |
| `$B$7`, `$B7`, `B$7` | the same cell, recording which axes were written absolute |
| `B2:D5` | a range, normalised whichever corner it was written from |
| `Sales!B2:D5` | a range on another sheet; a range cannot span two |
| `Growth` | a declared name, pointing at one cell or one range |

A range is read row-major, which is the order an aggregate sees its values in.

## Values

Five kinds: `number`, `text`, `boolean`, `blank`, and `error`.

Coercion to a number: blank is zero, `TRUE` is one and `FALSE` is zero, and text is a number only
when it is a decimal literal — otherwise `#VALUE!` rather than a silent zero.

Coercion to a condition: a number is false only at zero, blank is false, and the text `TRUE` and
`FALSE` convert. Any other text is `#VALUE!`.

Comparison orders numbers against numbers, text against text, and booleans against booleans;
mixing text and a number compares them as numbers if the text is a literal, and is `#VALUE!` if it
is not.

## Error values

| Value | When |
| --- | --- |
| `#DIV/0!` | division by zero, `MOD` by zero, `AVERAGE` of nothing numeric, `POWER(0, -n)` |
| `#VALUE!` | a value that cannot be coerced, a range handed to a function wanting one value, the wrong number of arguments |
| `#REF!` | a reference to a sheet that does not exist, or a range over the addressable limit |
| `#NAME?` | an undeclared name, or a function the registry does not hold |
| `#NUM!` | a number outside what the function accepts: more decimal places than the model scale, an exponent out of range |
| `#CYCLE!` | the cell is in a circular reference, or reads one |

An error is a value: it propagates through whatever reads it, and `IFERROR` is how a formula
chooses not to.

## Functions

Aggregates, over any mixture of values and ranges. They skip blanks and text and surface an error
from anywhere in their arguments.

`SUM` · `PRODUCT` · `AVERAGE` · `MIN` · `MAX` · `COUNT` · `COUNTA`

Arithmetic, on one value each unless stated.

`ABS` · `SIGN` · `ROUND(value, places)` · `INT` · `MOD(a, b)` · `POWER(base, exponent)` ·
`CEILING` · `FLOOR`

`ROUND` rounds half to even, `INT` and `FLOOR` go towards minus infinity, `CEILING` away from zero
upwards, and `MOD` takes the sign of its divisor.

Conditions and error handling.

`IF(condition, then [, else])` · `AND` · `OR` · `NOT` · `IFERROR(value, fallback)` · `ISERROR` ·
`ISBLANK` · `ISNUMBER` · `ISTEXT` · `NA`

`IF` with no third argument gives `FALSE`. Both branches are evaluated before `IF` chooses: nothing
in the language has a side effect, so there is nothing to gain from deferring one, and the
dependency set stays the whole formula rather than becoming a function of a value.

Text, positions counted from one.

`CONCAT` · `LEN` · `LEFT(text, n)` · `RIGHT(text, n)` · `MID(text, from, n)` · `UPPER` · `LOWER` ·
`TRIM` · `FIND(needle, haystack)`

Per-pass.

`GENERATION()` is **volatile**: it answers the number of the pass, so it changes when the model is
recomputed with nothing edited. `MODEL()` answers the model name and is not volatile.

Arity is declared in the registry rather than checked inside each implementation, so a call with
too few or too many arguments is `#VALUE!` from one place. A function name is matched without
regard to case; a declared name is matched exactly.
