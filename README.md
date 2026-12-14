# Supply Chain

**Play it: [nakhg.github.io/supply-chain-game](https://nakhg.github.io/supply-chain-game/)**

A browser game about who keeps the hospital supply dollar. Play a health system, a group purchasing organization (GPO) or a distributor. Each round deals five situations from that player's set, drawn at random, and you choose a move in each.

- **Margin is the score.** Each move adds to or takes from your organization's margin: cost taken out per case for a health system, net fees for a GPO, gross margin after cost to serve for a distributor.
- **Heat is the risk.** Moves that burn goodwill with customers, surgeons, members or regulators fill a gauge. A full gauge breaks a relationship and costs margin; heat left at the end comes due at renewal.
- **Red lines cost margin at once.** A few moves cross a legal or patient-safety line.

The best move in each situation is the one that earns the most margin without burning goodwill. In simulation, always taking the kindest move scores about 3.5 a round, the best move about 5.9, and always taking the most margin about 0.3, because it overheats 93% of the time.

There are two editions: **2027**, today's market, and **2032**, the same game if current trends come to pass (surgery leaving the hospital, bundled payments, tariffs and nearshoring, AI purchasing agents, tracked implants).

## Content

- `data/players.json`: the three players, their goals and the twelve plays each one runs.
- `data/bank_*.json`: 100 situations per player for 2027; `data/y2032/bank_*.json`: 50 per player for 2032.
- `scripts/check_game_bank.py` checks every situation: one best move, at least one tempting move, scores in range, plain-language style rules, and balance across the set.

Situations are illustrative, written from practitioners' experience and reviewed for accuracy. Numbers in them are examples, not data.

A companion to [Hospital Supply Spending](https://nakhg.github.io/hospital-cards/). Built by [George Nakhleh](https://nakhg.github.io/).

## Run it locally

```
python -m http.server 8000
```

then open http://localhost:8000.
