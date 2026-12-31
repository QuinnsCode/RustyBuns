## Neighbour grid
`piece` · also: spatial hash, buckets, crowd, broad phase, who is close, too slow with many · see: packages/util/src/near.ts, packages/util/pieces/samples/near.html

Finds who is near a spot by looking at a few squares of floor, not at everyone.

- When: more than about a hundred things that ask about each other, or a big map asked about every step.
- Feel: squares about as wide as the distance you ask for, or a little more: 4 metres for bullets, 8 for bushes, 16 for ramps. When things move, file them again each step.
- Wrong: it answers a few too many, so check the real distance after. Ask `within` about things filed with a reach and some come twice.
- Used by: Skate Tech Park, Park Hide and Seek, Git Recon
