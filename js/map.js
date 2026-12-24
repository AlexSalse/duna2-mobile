// Geração procedural de Arrakis, Especiaria, Rocha, Concreto e Névoa de Guerra

class GameMap {
  constructor(size) {
    this.size = size;
    this.tiles = new Uint8Array(size * size);
    this.spice = new Uint16Array(size * size);
    this.fog = new Uint8Array(size * size); // 0: escuro, 1: explorado, 2: visível agora
    this.concreteOwner = new Int8Array(size * size).fill(-1);
    this.dirty = true;
    this.generate();
  }

  idx(tx, ty) {
    return ty * this.size + tx;
  }

  inBounds(tx, ty) {
    return tx >= 0 && ty >= 0 && tx < this.size && ty < this.size;
  }

  getTile(tx, ty) {
    if (!this.inBounds(tx, ty)) return TERRAIN.ROCK;
    return this.tiles[this.idx(tx, ty)];
  }

  setTile(tx, ty, val) {
    if (!this.inBounds(tx, ty)) return;
    this.tiles[this.idx(tx, ty)] = val;
    this.dirty = true;
  }

  generate() {
    const N = this.size;
    // Base toda em areia
    this.tiles.fill(TERRAIN.SAND);

    // Dunas suaves
    const duneCount = Math.floor(N * 0.65);
    for (let i = 0; i < duneCount; i++) {
      this.paintBlob(
        Math.floor(Math.random() * N),
        Math.floor(Math.random() * N),
        2 + Math.floor(Math.random() * 3),
        TERRAIN.DUNE
      );
    }

    // Platôs de rocha espalhados (onde se constrói)
    const rockCount = Math.floor(N * 0.25);
    for (let i = 0; i < rockCount; i++) {
      this.paintBlob(
        6 + Math.floor(Math.random() * (N - 12)),
        6 + Math.floor(Math.random() * (N - 12)),
        2 + Math.floor(Math.random() * 3),
        TERRAIN.ROCK
      );
    }

    // Platô inicial do Jogador (canto inferior esquerdo)
    this.paintRect(4, N - 14, 10, 10, TERRAIN.ROCK);
    // Platô inicial da IA (canto superior direito)
    this.paintRect(N - 14, 4, 10, 10, TERRAIN.ROCK);

    // Campos de Especiaria (Melange) perto das bases e no centro
    this.paintSpice(16, N - 10, 4, 320);
    this.paintSpice(8, N - 18, 3, 280);
    this.paintSpice(N - 18, 8, 4, 320);
    this.paintSpice(N - 10, 16, 3, 280);

    // Grande campo central rico
    this.paintSpice(Math.floor(N / 2), Math.floor(N / 2), 5, 450);
    this.paintSpice(Math.floor(N * 0.35), Math.floor(N * 0.35), 4, 360);
    this.paintSpice(Math.floor(N * 0.65), Math.floor(N * 0.65), 4, 360);
  }

  paintRect(x0, y0, w, h, val) {
    for (let y = y0; y < y0 + h; y++) {
      for (let x = x0; x < x0 + w; x++) {
        if (this.inBounds(x, y)) {
          this.tiles[this.idx(x, y)] = val;
          this.spice[this.idx(x, y)] = 0;
        }
      }
    }
  }

  paintBlob(cx, cy, r, val) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy <= r * r + (Math.random() - 0.3) * 2) {
          const x = cx + dx;
          const y = cy + dy;
          if (this.inBounds(x, y)) {
            this.tiles[this.idx(x, y)] = val;
          }
        }
      }
    }
  }

  paintSpice(cx, cy, r, amount) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const d2 = dx * dx + dy * dy;
        if (d2 <= r * r) {
          const x = cx + dx;
          const y = cy + dy;
          if (!this.inBounds(x, y)) continue;
          const i = this.idx(x, y);
          if (this.tiles[i] === TERRAIN.ROCK || this.tiles[i] === TERRAIN.CONCRETE) continue;
          const rich = d2 <= (r * r) * 0.45;
          this.tiles[i] = rich ? TERRAIN.SPICE_THICK : TERRAIN.SPICE_LIGHT;
          this.spice[i] = rich ? amount : Math.floor(amount * 0.55);
        }
      }
    }
  }

  harvestAt(tx, ty, maxTake) {
    if (!this.inBounds(tx, ty)) return 0;
    const i = this.idx(tx, ty);
    const avail = this.spice[i];
    if (avail <= 0) return 0;
    const taken = Math.min(avail, maxTake);
    this.spice[i] -= taken;
    const prevTile = this.tiles[i];
    if (this.spice[i] <= 0) {
      this.spice[i] = 0;
      this.tiles[i] = TERRAIN.SAND;
    } else if (this.spice[i] < 160) {
      this.tiles[i] = TERRAIN.SPICE_LIGHT;
    }
    if (this.tiles[i] !== prevTile) this.dirty = true;
    return taken;
  }

  reveal(wx, wy, sightTiles) {
    const cx = Math.floor(wx);
    const cy = Math.floor(wy);
    const r = Math.ceil(sightTiles);
    const r2 = sightTiles * sightTiles;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy <= r2) {
          const tx = cx + dx;
          const ty = cy + dy;
          if (this.inBounds(tx, ty)) {
            this.fog[this.idx(tx, ty)] = 2;
          }
        }
      }
    }
  }

  decayFog() {
    for (let i = 0; i < this.fog.length; i++) {
      if (this.fog[i] === 2) this.fog[i] = 1;
    }
  }

  canPlaceBuilding(tx, ty, w, h, team, buildings) {
    // Precisa estar em rocha ou concreto
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const x = tx + dx;
        const y = ty + dy;
        if (!this.inBounds(x, y)) return false;
        const t = this.getTile(x, y);
        if (t !== TERRAIN.ROCK && t !== TERRAIN.CONCRETE) return false;
      }
    }

    // Não colidir com outros edifícios
    for (const b of buildings) {
      if (b.hp <= 0) continue;
      if (tx < b.tx + b.w && tx + w > b.tx && ty < b.ty + b.h && ty + h > b.ty) {
        return false;
      }
    }

    // Precisa estar perto de algum edifício aliado (proximidade de base)
    for (const b of buildings) {
      if (b.hp <= 0 || b.team !== team) continue;
      const distX = Math.max(0, b.tx - (tx + w), tx - (b.tx + b.w));
      const distY = Math.max(0, b.ty - (ty + h), ty - (b.ty + b.h));
      if (Math.max(distX, distY) <= 4) return true;
    }
    return false;
  }

  concreteCoverage(tx, ty, w, h) {
    let ok = 0;
    let total = w * h;
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        if (this.getTile(tx + dx, ty + dy) === TERRAIN.CONCRETE) ok++;
      }
    }
    return ok / total;
  }

  findRandomSpice(wx, wy, avoidList = [], maxRadius = 36) {
    const cx = Math.floor(wx);
    const cy = Math.floor(wy);
    const candidates = [];

    for (let dy = -maxRadius; dy <= maxRadius; dy++) {
      for (let dx = -maxRadius; dx <= maxRadius; dx++) {
        const tx = cx + dx;
        const ty = cy + dy;
        if (!this.inBounds(tx, ty)) continue;
        const i = this.idx(tx, ty);
        if (this.spice[i] <= 0) continue;

        // Evita pontos já reservados por outra Colheitadeira (anti-empilhamento)
        let crowded = false;
        for (const a of avoidList) {
          if (Math.hypot(a.x - (tx + 0.5), a.y - (ty + 0.5)) < 2.6) {
            crowded = true;
            break;
          }
        }
        const dist = Math.hypot(dx, dy);
        candidates.push({ tx, ty, dist, crowded, rich: this.spice[i] > 180 });
      }
    }

    if (candidates.length === 0) return null;

    // Prefere locais livres (não ocupados por outras colheitadeiras)
    const free = candidates.filter((c) => !c.crowded);
    const pool = free.length > 0 ? free : candidates;

    // Ordena por distância + leve bônus para especiaria densa e sorteia aleatoriamente entre os melhores
    pool.sort((a, b) => (a.dist - (a.rich ? 2.5 : 0)) - (b.dist - (b.rich ? 2.5 : 0)));
    const topK = Math.min(pool.length, Math.max(8, Math.floor(pool.length * 0.25)));
    const pick = pool[Math.floor(Math.random() * topK)];
    return { tx: pick.tx, ty: pick.ty };
  }
}
