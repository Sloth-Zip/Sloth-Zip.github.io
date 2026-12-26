# Quantum Circuit Lab

Build quantum circuits by clicking gates onto wires and watch the result update live.

**Live:** https://sloth-zip.github.io/quantum-lab/

## What it does
- 1 to 4 qubits, 10 steps, gates H, X, Y, Z, S, T, CNOT, CZ and SWAP
- State-vector simulator written from scratch in `sim.js`, no libraries
- Bloch sphere for every qubit (a dot inside the sphere means it is entangled)
- Probability bars coloured by phase, plus 1024-shot measurement histogram
- Example circuits: Bell pair, GHZ state, superposition, Grover search, phase kickback
- Step slider to run the circuit up to any point, undo, and share links that store the circuit in the address

## Run the tests
`node tests.js`

Open `index.html` in a browser to use it. No build step.
