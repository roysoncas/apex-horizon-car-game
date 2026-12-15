/**
 * Distance-based open-world chunk streaming modeled after ChunkStreamer.cs.
 * Dynamically toggles visibility and active colliders of City_Chunk_01..04.
 */
export class ChunkStreamer {
  constructor(chunks, loadDistance = 430, unloadDistance = 510) {
    this.chunks = chunks;
    this.loadDistance = loadDistance;
    this.unloadDistance = unloadDistance;
    this.activeColliders = [];
    this.loadedChunkNames = [];
    this.currentDistrict = 'Downtown Core';
  }

  update(playerPos) {
    this.activeColliders.length = 0;
    this.loadedChunkNames.length = 0;

    let closestDist = Infinity;
    let closestLabel = this.currentDistrict;

    for (let i = 0; i < this.chunks.length; i++) {
      const chunk = this.chunks[i];
      const dx = playerPos.x - chunk.centerPosition.x;
      const dz = playerPos.z - chunk.centerPosition.z;
      const dist = Math.hypot(dx, dz);

      if (dist < closestDist) {
        closestDist = dist;
        closestLabel = chunk.label;
      }

      if (dist <= this.loadDistance && !chunk.loaded) {
        chunk.loaded = true;
        chunk.group.visible = true;
      } else if (dist >= this.unloadDistance && chunk.loaded) {
        chunk.loaded = false;
        chunk.group.visible = false;
      }

      if (chunk.loaded) {
        this.loadedChunkNames.push(chunk.sceneName);
        for (let c = 0; c < chunk.colliders.length; c++) {
          this.activeColliders.push(chunk.colliders[c]);
        }
      }
    }

    this.currentDistrict = closestLabel;
  }
}
