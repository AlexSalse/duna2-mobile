// Carregador de Texturas PBR e Sprites 3D Fotorrealistas 2026 (nanobanana) + Overlays Táticos

const SPRITE_MANIFEST = {
  bldg_conyard: 'assets/sprites/bldg_conyard.png',
  bldg_windtrap: 'assets/sprites/bldg_windtrap.png',
  bldg_refinery: 'assets/sprites/bldg_refinery.png',
  bldg_heavy_factory: 'assets/sprites/bldg_heavy_factory.png',
  bldg_barracks: 'assets/sprites/bldg_barracks.png',
  bldg_radar: 'assets/sprites/bldg_radar.png',
  bldg_turret: 'assets/sprites/bldg_turret.png',
  bldg_palace: 'assets/sprites/bldg_palace.png',
  bldg_silo: 'assets/sprites/bldg_silo.png',
  bldg_repair: 'assets/sprites/bldg_repair.png',
  unit_harvester: 'assets/sprites/unit_harvester.png',
  unit_tank: 'assets/sprites/unit_tank.png',
  unit_missile_tank: 'assets/sprites/unit_missile_tank.png',
  unit_carryall: 'assets/sprites/unit_carryall.png',
  unit_trike: 'assets/sprites/unit_trike.png',
  unit_devastator: 'assets/sprites/unit_devastator.png',
};

const BUILDING_SPRITE_MAP = {
  conyard: 'bldg_conyard',
  windtrap: 'bldg_windtrap',
  refinery: 'bldg_refinery',
  silo: 'bldg_silo',
  barracks: 'bldg_barracks',
  light_factory: 'bldg_heavy_factory',
  heavy_factory: 'bldg_heavy_factory',
  radar: 'bldg_radar',
  repair: 'bldg_repair',
  turret: 'bldg_turret',
  rocket_turret: 'bldg_turret',
  palace: 'bldg_palace',
};

const UNIT_SPRITE_MAP = {
  harvester: 'unit_harvester',
  tank: 'unit_tank',
  siege_tank: 'unit_devastator',
  missile_tank: 'unit_missile_tank',
  trike: 'unit_trike',
  quad: 'unit_trike',
  sonic_tank: 'unit_tank',
  devastator: 'unit_devastator',
  deviator: 'unit_missile_tank',
};

const Assets = {
  sandImg: null,
  rockImg: null,
  spiceImg: null,
  concreteImg: null,
  sandPattern: null,
  rockPattern: null,
  spicePattern: null,
  concretePattern: null,
  sprites: {},
  loaded: false,
  load(onReady) {
    const texList = [
      ['sandImg', 'assets/sand_tex.jpg'],
      ['rockImg', 'assets/rock_tex.jpg'],
      ['spiceImg', 'assets/spice_tex.jpg'],
      ['concreteImg', 'assets/concrete_tex.jpg'],
    ];
    const spriteEntries = Object.entries(SPRITE_MANIFEST);
    const total = texList.length + spriteEntries.length;
    let count = 0;

    const done = () => {
      count++;
      if (count >= total) {
        this.loaded = true;
        if (onReady) onReady();
      }
    };

    for (const [key, src] of texList) {
      const img = new Image();
      img.onload = done;
      img.onerror = done;
      img.src = src;
      this[key] = img;
    }

    for (const [key, src] of spriteEntries) {
      const img = new Image();
      img.onload = done;
      img.onerror = done;
      img.src = src;
      this.sprites[key] = img;
    }
  },
  ensurePatterns(ctx) {
    if (!this.sandPattern && this.sandImg?.complete && this.sandImg.naturalWidth > 0) {
      this.sandPattern = ctx.createPattern(this.sandImg, 'repeat');
    }
    if (!this.rockPattern && this.rockImg?.complete && this.rockImg.naturalWidth > 0) {
      this.rockPattern = ctx.createPattern(this.rockImg, 'repeat');
    }
    if (!this.spicePattern && this.spiceImg?.complete && this.spiceImg.naturalWidth > 0) {
      this.spicePattern = ctx.createPattern(this.spiceImg, 'repeat');
    }
    if (!this.concretePattern && this.concreteImg?.complete && this.concreteImg.naturalWidth > 0) {
      this.concretePattern = ctx.createPattern(this.concreteImg, 'repeat');
    }
  },
};

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawGlow(ctx, x, y, r, color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function getSpriteThumbUrl(kind, id) {
  if (kind === 'building') {
    if (id === 'concrete') return 'assets/concrete_tex.jpg';
    const key = BUILDING_SPRITE_MAP[id];
    return key ? SPRITE_MANIFEST[key] : null;
  }
  const key = UNIT_SPRITE_MAP[id];
  return key ? SPRITE_MANIFEST[key] : null;
}

function drawBuildingSprite(ctx, type, x, y, wPx, hPx, houseColor, houseDark, time = 0, isIcon = false, turretAngle = -Math.PI / 2) {
  ctx.save();
  ctx.translate(x, y);

  if (type === 'concrete') {
    if (Assets.concretePattern && !isIcon) {
      ctx.fillStyle = Assets.concretePattern;
      ctx.fillRect(0, 0, wPx, hPx);
    } else if (Assets.concreteImg?.complete) {
      ctx.drawImage(Assets.concreteImg, 0, 0, wPx, hPx);
    } else {
      ctx.fillStyle = '#5c5852';
      ctx.fillRect(0, 0, wPx, hPx);
    }
    ctx.strokeStyle = 'rgba(20,16,12,0.55)';
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, wPx - 1, hPx - 1);
    ctx.restore();
    return;
  }

  const key = BUILDING_SPRITE_MAP[type];
  const img = key ? Assets.sprites[key] : null;

  // Aura/sinalizador discreto da facção sob a estrutura (identificação imediata aliado vs inimigo)
  if (!isIcon) {
    ctx.save();
    ctx.strokeStyle = houseColor;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 2;
    roundRectPath(ctx, 2, 2, wPx - 4, hPx - 4, 8);
    ctx.stroke();
    ctx.restore();
  }

  if (img && img.complete && img.naturalWidth > 0) {
    ctx.save();
    if (!isIcon) {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetX = 4;
      ctx.shadowOffsetY = 6;
    }

    if (type === 'turret' || type === 'rocket_turret') {
      ctx.translate(wPx / 2, hPx / 2);
      ctx.rotate(turretAngle + Math.PI / 2);
      ctx.drawImage(img, -wPx * 0.52, -hPx * 0.52, wPx * 1.04, hPx * 1.04);
      if (type === 'rocket_turret') {
        drawGlow(ctx, 0, -hPx * 0.2, wPx * 0.26, 'rgba(255, 100, 40, 0.55)');
      }
    } else {
      const pad = isIcon ? 0 : -wPx * 0.03;
      ctx.drawImage(img, pad, pad, wPx - pad * 2, hPx - pad * 2);
    }
    ctx.restore();

    // Overlays dinâmicos 2026 sobre o sprite 3D fotorrealista
    if (!isIcon) {
      // Faixa LED da Casa no canto superior
      ctx.fillStyle = houseColor;
      roundRectPath(ctx, 6, 4, Math.min(24, wPx * 0.28), 3.5, 2);
      ctx.fill();

      if (type === 'windtrap') {
        const pulse = 0.4 + 0.45 * Math.sin(time * 5);
        drawGlow(ctx, wPx * 0.34, hPx * 0.46, wPx * 0.22, `rgba(60, 220, 255, ${pulse})`);
        drawGlow(ctx, wPx * 0.66, hPx * 0.46, wPx * 0.22, `rgba(60, 220, 255, ${pulse})`);
      } else if (type === 'radar') {
        ctx.save();
        ctx.translate(wPx * 0.36, hPx * 0.36);
        ctx.rotate(time * 2.2);
        const sweep = ctx.createRadialGradient(0, 0, 2, 0, 0, wPx * 0.45);
        sweep.addColorStop(0, 'rgba(80, 255, 165, 0.35)');
        sweep.addColorStop(1, 'rgba(80, 255, 165, 0)');
        ctx.fillStyle = sweep;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, wPx * 0.45, -0.45, 0.45);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else if (type === 'refinery') {
        const beacon = 0.4 + 0.6 * Math.abs(Math.sin(time * 4));
        drawGlow(ctx, wPx * 0.68, hPx * 0.78, 9, `rgba(255, 190, 60, ${beacon})`);
      } else if (type === 'palace') {
        const glow = 0.25 + 0.2 * Math.sin(time * 3);
        drawGlow(ctx, wPx * 0.5, hPx * 0.42, wPx * 0.35, `rgba(255, 200, 90, ${glow})`);
      }
    }
  } else {
    // Fallback geométrico rápido enquanto carrega
    ctx.fillStyle = houseDark;
    roundRectPath(ctx, 2, 2, wPx - 4, hPx - 4, 4);
    ctx.fill();
  }

  ctx.restore();
}

function drawUnitSprite(ctx, type, x, y, angle, turretAngle, houseColor, houseDark, size = 34, carryRatio = 0, recoil = 0) {
  ctx.save();
  ctx.translate(x, y);

  if (type === 'infantry' || type === 'trooper' || type === 'fremen_unit' || type === 'saboteur_unit') {
    // Esquadrão tático detalhado (2 soldados lado a lado para visual 2026)
    const offsets = type === 'saboteur_unit' ? [[0, 0]] : [[-4, -3], [4, 3]];
    for (const [ox, oy] of offsets) {
      ctx.save();
      ctx.translate(ox, oy);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.ellipse(2, 3, 5.5, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.rotate(angle);
      ctx.fillStyle = '#262320';
      ctx.fillRect(-5, -3.5, 3.5, 7);
      const ig = ctx.createRadialGradient(-1, -1, 0.5, 0, 0, 5);
      ig.addColorStop(0, type === 'fremen_unit' ? '#f5c76e' : type === 'saboteur_unit' ? '#58c97a' : houseColor);
      ig.addColorStop(1, '#181614');
      ctx.fillStyle = ig;
      ctx.beginPath();
      ctx.arc(0, 0, 4.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = type === 'trooper' ? '#ff7d38' : '#dce5ed';
      ctx.fillRect(2, -1.2, 8.5, 2.4);
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  const key = UNIT_SPRITE_MAP[type];
  const img = key ? Assets.sprites[key] : null;
  const drawSize =
    type === 'harvester'
      ? size * 1.48
      : type === 'devastator' || type === 'siege_tank'
      ? size * 1.42
      : type === 'trike'
      ? size * 1.05
      : type === 'quad'
      ? size * 1.18
      : size * 1.3;

  if (img && img.complete && img.naturalWidth > 0) {
    ctx.save();
    // Anel sutil de identificação da facção sob o veículo
    ctx.fillStyle = houseColor;
    ctx.globalAlpha = 0.25;
    ctx.beginPath();
    ctx.arc(0, 0, drawSize * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.rotate(turretAngle || angle);
    const rc = recoil * 3.5;

    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetX = 3;
    ctx.shadowOffsetY = 5;
    ctx.drawImage(img, -drawSize / 2 - rc, -drawSize / 2, drawSize, drawSize);
    ctx.shadowColor = 'transparent';

    // Emblema luminoso da Casa + assinatura visual de unidades especiais
    ctx.fillStyle = houseColor;
    ctx.fillRect(-drawSize * 0.22 - rc, -3, 7, 6);

    if (type === 'sonic_tank') {
      drawGlow(ctx, drawSize * 0.22, 0, 12, 'rgba(90, 225, 255, 0.72)');
    } else if (type === 'deviator') {
      drawGlow(ctx, drawSize * 0.15, 0, 11, 'rgba(95, 255, 110, 0.68)');
    } else if (type === 'devastator') {
      drawGlow(ctx, -drawSize * 0.1, 0, 10, 'rgba(255, 90, 40, 0.55)');
    } else if (type === 'harvester' && carryRatio > 0.05) {
      // Barra de carga de especiaria brilhante sobre o tanque da colheitadeira
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.fillRect(-drawSize * 0.3, -4, drawSize * 0.28, 8);
      ctx.fillStyle = '#ff9d2e';
      ctx.fillRect(-drawSize * 0.29, -3, drawSize * 0.26 * carryRatio, 6);
    }
    ctx.restore();
  } else {
    ctx.fillStyle = houseColor;
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.35, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawCarryallSprite(ctx, x, y, angle, houseColor, houseDark, time, carrying) {
  const img = Assets.sprites.unit_carryall;
  ctx.save();

  // Sombra projetada distante no chão (sensação de altitude 3D!)
  ctx.save();
  ctx.translate(x + 26, y + 32);
  ctx.rotate(angle);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 28, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.translate(x, y);
  ctx.rotate(angle);

  if (img && img.complete && img.naturalWidth > 0) {
    const scalePulse = 1 + Math.sin(time * 40) * 0.025;
    const sz = 66 * scalePulse;
    ctx.drawImage(img, -sz / 2, -sz / 2, sz, sz);
    drawGlow(ctx, -sz * 0.36, -5, 9, 'rgba(255, 175, 65, 0.7)');
    drawGlow(ctx, -sz * 0.36, 5, 9, 'rgba(255, 175, 65, 0.7)');
    ctx.fillStyle = houseColor;
    ctx.fillRect(-6, -3, 10, 6);
  } else {
    ctx.fillStyle = houseColor;
    ctx.fillRect(-16, -8, 32, 16);
  }

  if (carrying) {
    ctx.strokeStyle = '#ffbe47';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function createIconElement(kind, id, house) {
  const url = getSpriteThumbUrl(kind, id);
  if (url) {
    const img = document.createElement('img');
    img.src = url;
    img.alt = '';
    img.className = 'bc-thumb';
    img.loading = 'eager';
    return img;
  }
  const c = document.createElement('canvas');
  c.width = 48;
  c.height = 48;
  const ctx = c.getContext('2d');
  drawUnitSprite(ctx, id, 24, 24, -Math.PI / 4, -Math.PI / 4, house.color, house.colorDark, 32, 0.65);
  return c;
}
