/**
 * CraftBot VLA — Dual-Robot (Hi3R-VLA & REKI UR5) 2D Minecraft Sandbox
 * - 100% crisp 16x16 pixel-art Minecraft block textures & mobs (Villager PNJ, Zombie, Cave Spider)
 * - Two autonomous/commandable robots:
 *     1) Hi3R-VLA (tracked VLM rover with 2-DOF manipulator)
 *     2) REKI (Universal Robots UR5 6-DOF silver-and-blue arm on wheeled mobile base)
 * - Explicit "RoboProgress predicted progress:" bar + Guardian failure recovery + Diffusion rollouts
 * - World events: Night/Stars/Moon, Pixel Rain, Lightning Strike, Zombie/Spider/PNJ Spawns, Supply Drop, TNT Detonation & Robot Dance!
 */
(function () {
  "use strict";

  // ============================================================================
  // CONSTANTS (STRICT UPPER_SNAKE_CASE)
  // ============================================================================
  const TEX_SIZE = 16;
  const PIXEL_SCALE = 2;
  const TILE_SIZE = TEX_SIZE * PIXEL_SCALE; // 32px exact 2x integer pixel scaling
  const GRAVITY = 1420;
  const ROBOT_SPEED = 142;
  const JUMP_VELOCITY = -475;
  const MAX_STEP_UP_TILES = 1;
  const MAX_JUMP_UP_TILES = 3;
  const MAX_PARTICLES = 320;
  const MAX_RAIN_DROPS = 150;
  const MAX_FALLING_BLOCKS = 32;
  const SLIP_PROBABILITY = 0.2;
  const CURSOR_HANDOVER_TIME = 1.15;
  const CONTENT_MAX_WIDTH = 1120;
  const CLOUD_COUNT = 6;
  const STAR_COUNT = 55;
  const ROLLOUT_COUNT = 3;
  const FIXED_DT_CAP = 0.05;

  // Authentic Minecraft Block IDs
  const BLOCK_AIR = 0;
  const BLOCK_GRASS = 1;
  const BLOCK_DIRT = 2;
  const BLOCK_STONE = 3;
  const BLOCK_COBBLESTONE = 4;
  const BLOCK_DEEPSLATE = 5;
  const BLOCK_OBSIDIAN = 6;
  const BLOCK_OAK_LOG = 7;
  const BLOCK_OAK_LEAVES = 8;
  const BLOCK_OAK_PLANKS = 9;
  const BLOCK_DIAMOND_ORE = 10;
  const BLOCK_GOLD_ORE = 11;
  const BLOCK_EMERALD_ORE = 12;
  const BLOCK_REDSTONE_ORE = 13;
  const BLOCK_COAL_ORE = 14;
  const BLOCK_TNT = 15;
  const BLOCK_BOOKSHELF = 16;
  const BLOCK_GOLD_BLOCK = 17;
  const BLOCK_DIAMOND_BLOCK = 18;
  const BLOCK_BRICKS = 19;
  const BLOCK_CHISELED_STONE = 20;
  const BLOCK_LAVA = 21;
  const BLOCK_TORCH = 22;
  const BLOCK_COBWEB = 23;
  const BLOCK_CRAFTING_TABLE = 24;
  const BLOCK_CHEST = 25;

  // Background cave / hut wall IDs
  const BG_NONE = 0;
  const BG_CAVE_STONE = 1;
  const BG_CAVE_DEEPSLATE = 2;
  const BG_OAK_PLANKS = 3;
  const BG_COBBLESTONE = 4;

  // Minecraft pixel flora / cave decor IDs
  const DECOR_NONE = 0;
  const DECOR_TALL_GRASS = 1;
  const DECOR_POPPY = 2;
  const DECOR_DANDELION = 3;
  const DECOR_RED_MUSHROOM = 4;
  const DECOR_BROWN_MUSHROOM = 5;

  const STACKABLE_MC_BLOCKS = [
    BLOCK_TNT,
    BLOCK_BOOKSHELF,
    BLOCK_GOLD_BLOCK,
    BLOCK_BRICKS,
    BLOCK_OAK_PLANKS,
  ];

  const BLOCK_META = {
    [BLOCK_GRASS]: { solid: true, breakable: true, particle: "#5d9b37" },
    [BLOCK_DIRT]: { solid: true, breakable: true, particle: "#866043" },
    [BLOCK_STONE]: { solid: true, breakable: true, particle: "#7d7d7d" },
    [BLOCK_COBBLESTONE]: { solid: true, breakable: true, particle: "#757575" },
    [BLOCK_DEEPSLATE]: { solid: true, breakable: true, particle: "#49494f" },
    [BLOCK_OBSIDIAN]: { solid: true, breakable: false, particle: "#2c2142" },
    [BLOCK_OAK_LOG]: { solid: false, breakable: true, particle: "#6b5230" },
    [BLOCK_OAK_LEAVES]: { solid: false, breakable: true, particle: "#4c962e" },
    [BLOCK_OAK_PLANKS]: { solid: true, breakable: true, particle: "#a2824e" },
    [BLOCK_DIAMOND_ORE]: { solid: true, breakable: true, particle: "#4aedd9" },
    [BLOCK_GOLD_ORE]: { solid: true, breakable: true, particle: "#fcee4b" },
    [BLOCK_EMERALD_ORE]: { solid: true, breakable: true, particle: "#17dd62" },
    [BLOCK_REDSTONE_ORE]: { solid: true, breakable: true, particle: "#ff1f1f" },
    [BLOCK_COAL_ORE]: { solid: true, breakable: true, particle: "#2a2a2a" },
    [BLOCK_TNT]: { solid: true, breakable: true, particle: "#db2f1f" },
    [BLOCK_BOOKSHELF]: { solid: true, breakable: true, particle: "#a2824e" },
    [BLOCK_GOLD_BLOCK]: { solid: true, breakable: true, particle: "#fcee4b" },
    [BLOCK_DIAMOND_BLOCK]: { solid: true, breakable: true, particle: "#4aedd9" },
    [BLOCK_BRICKS]: { solid: true, breakable: true, particle: "#964b3b" },
    [BLOCK_CHISELED_STONE]: { solid: true, breakable: false, particle: "#8e8e8e" },
    [BLOCK_LAVA]: { solid: false, breakable: true, particle: "#f58618" },
    [BLOCK_TORCH]: { solid: false, breakable: true, particle: "#ffd83d" },
    [BLOCK_COBWEB]: { solid: false, breakable: true, particle: "#e5e7eb" },
    [BLOCK_CRAFTING_TABLE]: { solid: false, breakable: false, particle: "#a2824e" },
    [BLOCK_CHEST]: { solid: false, breakable: false, particle: "#b67e36" },
  };

  const HI3R_TASK_ROTATION = [
    "mine_diamond_trade",
    "defend_village",
    "explore_cave",
    "stack_tower",
    "dance",
  ];

  const REKI_TASK_ROTATION = [
    "stack_tower",
    "build_arch",
    "defend_village",
    "mine_diamond_trade",
    "dance",
  ];

  const POINTACT_TASK_ROTATION = [
    "explore_cave",
    "stack_tower",
    "mine_diamond_trade",
    "defend_village",
    "dance",
  ];

  const SAWAM_TASK_ROTATION = [
    "build_arch",
    "defend_village",
    "mine_diamond_trade",
    "explore_cave",
    "dance",
  ];

  const VILLAGER_QUIPS = [
    "Hrmm! 1💎 → 1 Emerald!",
    "Guardian protects us! 🛡️",
    "Diamonds down near lava!",
    "Watch out for Zombies! 🧟",
    "Bookshelves for NeurIPS! 📚",
  ];

  const ORE_VEIN_COORDS = [
    [3, 3, 1], [4, 3, 0], [3, 4, 2], [4, 4, 1],
    [10, 2, 1], [11, 2, 0], [11, 3, 2],
    [6, 8, 0], [7, 8, 1], [6, 9, 1], [7, 9, 2], [8, 9, 2],
    [12, 10, 0], [13, 10, 1], [12, 11, 2],
    [3, 11, 1], [4, 11, 0], [4, 12, 2],
  ];

  // ============================================================================
  // 16x16 MINECRAFT PIXEL-ART TEXTURE ATLAS BUILDER
  // ============================================================================
  function createRng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeTexCanvas() {
    let c = document.createElement("canvas");
    c.width = TEX_SIZE;
    c.height = TEX_SIZE;
    let cctx = c.getContext("2d");
    cctx.imageSmoothingEnabled = false;
    return { canvas: c, ctx: cctx };
  }

  function pxSet(tctx, x, y, color) {
    if (x < 0 || x >= TEX_SIZE || y < 0 || y >= TEX_SIZE) return;
    tctx.fillStyle = color;
    tctx.fillRect(x, y, 1, 1);
  }

  function cloneDarkenedCanvas(srcCanvas, darkenAlpha) {
    let out = makeTexCanvas();
    out.ctx.drawImage(srcCanvas, 0, 0);
    out.ctx.fillStyle = "rgba(10, 14, 22, " + darkenAlpha + ")";
    out.ctx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
    return out.canvas;
  }

  let blockTextures = {};
  let bgTextures = {};
  let lavaFrames = [];
  let diamondGemSprite = null;
  let emeraldGemSprite = null;

  function buildMinecraftTextures() {
    let rng = createRng(133742);

    // 1. DIRT
    let dirt = makeTexCanvas();
    let dirtPalette = ["#866043", "#79553a", "#966c4a", "#6b4b32", "#866043"];
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        let r = rng();
        let col = r < 0.06 ? "#7a7a7a" : r < 0.13 ? "#593d29" : dirtPalette[Math.floor(rng() * dirtPalette.length)];
        pxSet(dirt.ctx, x, y, col);
      }
    }
    blockTextures[BLOCK_DIRT] = dirt.canvas;

    // 2. GRASS BLOCK SIDE
    let grass = makeTexCanvas();
    grass.ctx.drawImage(dirt.canvas, 0, 0);
    let grassOverhang = [4, 3, 5, 3, 2, 4, 6, 4, 3, 5, 3, 2, 4, 5, 3, 3];
    let grassGreens = ["#5d9b37", "#6db042", "#4e862c", "#78bc4c", "#5d9b37"];
    for (let x = 0; x < 16; x++) {
      let gh = grassOverhang[x];
      for (let y = 0; y < gh; y++) {
        let gCol = y === 0
          ? (x % 2 === 0 ? "#78bc4c" : "#6db042")
          : grassGreens[Math.floor(rng() * grassGreens.length)];
        pxSet(grass.ctx, x, y, gCol);
      }
      pxSet(grass.ctx, x, gh, "#593d29");
    }
    blockTextures[BLOCK_GRASS] = grass.canvas;

    // 3. SMOOTH STONE
    let stone = makeTexCanvas();
    let stoneShades = ["#7d7d7d", "#878787", "#727272", "#686868", "#8f8f8f"];
    for (let y = 0; y < 16; y++) {
      let curCol = stoneShades[Math.floor(rng() * stoneShades.length)];
      let runLeft = 1 + Math.floor(rng() * 4);
      for (let x = 0; x < 16; x++) {
        if (runLeft <= 0) {
          curCol = stoneShades[Math.floor(rng() * stoneShades.length)];
          runLeft = 2 + Math.floor(rng() * 4);
        }
        pxSet(stone.ctx, x, y, curCol);
        runLeft--;
      }
    }
    blockTextures[BLOCK_STONE] = stone.canvas;

    // 4. COBBLESTONE
    let cobble = makeTexCanvas();
    let seeds = [
      [2, 2], [7, 3], [13, 2],
      [4, 7], [10, 6], [15, 8],
      [2, 12], [8, 11], [13, 13],
      [6, 15], [11, 15],
    ];
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        let d1 = 999;
        let d2 = 999;
        let bestS = seeds[0];
        for (let si = 0; si < seeds.length; si++) {
          let dx = Math.abs(x - seeds[si][0]);
          let dy = Math.abs(y - seeds[si][1]);
          if (dx > 8) dx = 16 - dx;
          if (dy > 8) dy = 16 - dy;
          let d = Math.hypot(dx, dy);
          if (d < d1) {
            d2 = d1;
            d1 = d;
            bestS = seeds[si];
          } else if (d < d2) {
            d2 = d;
          }
        }
        let col = "#7a7a7a";
        if (d2 - d1 < 0.85) col = "#474747";
        else if (y < bestS[1] || x < bestS[0]) col = "#969696";
        else if (y > bestS[1] + 1) col = "#636363";
        pxSet(cobble.ctx, x, y, col);
      }
    }
    blockTextures[BLOCK_COBBLESTONE] = cobble.canvas;

    // 5. DEEPSLATE
    let deepslate = makeTexCanvas();
    let deepShades = ["#49494f", "#3e3e44", "#55555c", "#333338", "#434349"];
    for (let y = 0; y < 16; y++) {
      let cur = deepShades[Math.floor(rng() * deepShades.length)];
      let run = 2;
      for (let x = 0; x < 16; x++) {
        if (run <= 0) {
          cur = deepShades[Math.floor(rng() * deepShades.length)];
          run = 2 + Math.floor(rng() * 3);
        }
        if ((y % 4 === 3 && x % 5 !== 0) || (x === (y >= 8 ? 7 : 12) && y % 4 !== 0)) {
          pxSet(deepslate.ctx, x, y, "#29292e");
        } else {
          pxSet(deepslate.ctx, x, y, cur);
        }
        run--;
      }
    }
    blockTextures[BLOCK_DEEPSLATE] = deepslate.canvas;

    // 6. OBSIDIAN
    let obsidian = makeTexCanvas();
    let obsShades = ["#14121d", "#1d162b", "#2a1f3d", "#0e0b14", "#382952"];
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        let idxCol = Math.floor((Math.sin((x + y) * 0.7) * 0.5 + 0.5 + rng() * 0.5) * 2.5) % obsShades.length;
        pxSet(obsidian.ctx, x, y, obsShades[idxCol]);
      }
    }
    blockTextures[BLOCK_OBSIDIAN] = obsidian.canvas;

    // 7. OAK LOG
    let oakLog = makeTexCanvas();
    let barkCols = ["#574327", "#6b5230", "#47361f", "#765b36", "#5f492b"];
    for (let x = 0; x < 16; x++) {
      let baseBark = barkCols[x % barkCols.length];
      for (let y = 0; y < 16; y++) {
        let c = rng() < 0.24 ? barkCols[Math.floor(rng() * barkCols.length)] : baseBark;
        if (x === 0 || x === 15) c = "#3d2e1a";
        pxSet(oakLog.ctx, x, y, c);
      }
    }
    blockTextures[BLOCK_OAK_LOG] = oakLog.canvas;

    // 8. OAK LEAVES
    let leaves = makeTexCanvas();
    let leafCols = ["#3b7d23", "#4c962e", "#2d6319", "#5cad3a", "#234f13"];
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        pxSet(leaves.ctx, x, y, leafCols[Math.floor(rng() * leafCols.length)]);
      }
    }
    blockTextures[BLOCK_OAK_LEAVES] = leaves.canvas;

    // 9. OAK PLANKS
    let planks = makeTexCanvas();
    let seamXs = [7, 13, 4, 10];
    let plankTones = ["#a2824e", "#ab8a54", "#987947", "#b3925b"];
    for (let y = 0; y < 16; y++) {
      let board = Math.floor(y / 4);
      let rowInBoard = y % 4;
      for (let x = 0; x < 16; x++) {
        if (rowInBoard === 3 || x === seamXs[board]) {
          pxSet(planks.ctx, x, y, "#6b512d");
        } else if (rowInBoard === 0) {
          pxSet(planks.ctx, x, y, "#bc9a63");
        } else {
          pxSet(planks.ctx, x, y, plankTones[(x + board * 3 + Math.floor(rng() * 2)) % plankTones.length]);
        }
      }
    }
    blockTextures[BLOCK_OAK_PLANKS] = planks.canvas;

    // 10. MINECRAFT ORES
    function makeOreTexture(baseCanvas, hi, mid, dark) {
      let ore = makeTexCanvas();
      ore.ctx.drawImage(baseCanvas, 0, 0);
      let shades = [hi, mid, dark];
      for (let i = 0; i < ORE_VEIN_COORDS.length; i++) {
        pxSet(ore.ctx, ORE_VEIN_COORDS[i][0], ORE_VEIN_COORDS[i][1], shades[ORE_VEIN_COORDS[i][2]]);
      }
      return ore.canvas;
    }

    blockTextures[BLOCK_DIAMOND_ORE] = makeOreTexture(deepslate.canvas, "#b2fff6", "#4aedd9", "#1aa396");
    blockTextures[BLOCK_GOLD_ORE] = makeOreTexture(stone.canvas, "#fffb9e", "#fcee4b", "#bf8a15");
    blockTextures[BLOCK_EMERALD_ORE] = makeOreTexture(deepslate.canvas, "#98f9b6", "#17dd62", "#0c943c");
    blockTextures[BLOCK_REDSTONE_ORE] = makeOreTexture(deepslate.canvas, "#ff8585", "#ff1f1f", "#990a0a");
    blockTextures[BLOCK_COAL_ORE] = makeOreTexture(stone.canvas, "#474747", "#262626", "#121212");

    // 11. TNT BLOCK
    let tnt = makeTexCanvas();
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        if (y === 0) {
          pxSet(tnt.ctx, x, y, x % 2 === 0 ? "#9e2518" : "#6b6b6b");
        } else if (y === 15) {
          pxSet(tnt.ctx, x, y, "#7f180e");
        } else if (y >= 5 && y <= 10) {
          pxSet(tnt.ctx, x, y, y === 5 || y === 10 ? "#d6d6d6" : "#f5f5f5");
        } else {
          let stick = Math.floor(x / 4);
          let stickCols = ["#db2f1f", "#c22415", "#e63e2e", "#b51e10"];
          pxSet(tnt.ctx, x, y, stickCols[(stick + (x % 4 === 0 ? 1 : 0)) % stickCols.length]);
        }
      }
    }
    let tntPixels = [
      [2, 6], [3, 6], [4, 6], [3, 7], [3, 8], [3, 9],
      [6, 6], [6, 7], [6, 8], [6, 9], [7, 7], [8, 8], [9, 6], [9, 7], [9, 8], [9, 9],
      [11, 6], [12, 6], [13, 6], [12, 7], [12, 8], [12, 9],
    ];
    for (let i = 0; i < tntPixels.length; i++) {
      pxSet(tnt.ctx, tntPixels[i][0], tntPixels[i][1], "#171717");
    }
    blockTextures[BLOCK_TNT] = tnt.canvas;

    // 12. BOOKSHELF
    let shelf = makeTexCanvas();
    shelf.ctx.drawImage(planks.canvas, 0, 0);
    for (let rowShelf = 0; rowShelf < 2; rowShelf++) {
      let sy = rowShelf === 0 ? 3 : 9;
      for (let y = sy; y < sy + 5; y++) {
        for (let x = 1; x < 15; x++) pxSet(shelf.ctx, x, y, "#26190e");
      }
      let bookColors = ["#b91c1c", "#1d4ed8", "#15803d", "#d97706", "#7e22ce", "#0f766e", "#be123c"];
      let bx = 1;
      let bi = rowShelf * 3;
      while (bx < 14) {
        let bw = 2;
        let bcol = bookColors[bi % bookColors.length];
        for (let dx = 0; dx < bw && bx + dx < 15; dx++) {
          for (let dy = 1; dy < 5; dy++) {
            pxSet(shelf.ctx, bx + dx, sy + dy, dy === 2 && dx === 0 ? "#fde68a" : bcol);
          }
        }
        bx += bw + (bi % 2 === 1 ? 1 : 0);
        bi++;
      }
    }
    blockTextures[BLOCK_BOOKSHELF] = shelf.canvas;

    // 13. GOLD & DIAMOND BLOCKS
    function makeMineralBlock(light, bright, main, deep, border) {
      let mb = makeTexCanvas();
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          let c = main;
          if (x === 0 || y === 0) c = border;
          else if (x === 15 || y === 15) c = deep;
          else if (x === 1 || y === 1) c = light;
          else if (x === 14 || y === 14) c = border;
          else if ((x + y) % 7 === 0 || (x + y) % 7 === 1) c = light;
          else if ((x + y) % 7 === 4) c = bright;
          pxSet(mb.ctx, x, y, c);
        }
      }
      return mb.canvas;
    }
    blockTextures[BLOCK_GOLD_BLOCK] = makeMineralBlock("#fffb9e", "#ffe84d", "#f5c422", "#b8820e", "#d9a318");
    blockTextures[BLOCK_DIAMOND_BLOCK] = makeMineralBlock("#d4fff9", "#7af7e8", "#4aedd9", "#1aa396", "#2ac9b8");

    // 14. BRICKS
    let bricks = makeTexCanvas();
    let brickShades = ["#964b3b", "#a65544", "#854031", "#9e5040"];
    for (let y = 0; y < 16; y++) {
      let row = Math.floor(y / 4);
      let mortarY = y % 4 === 3;
      let offset = (row % 2) * 4;
      for (let x = 0; x < 16; x++) {
        let mortarX = (x + offset) % 8 === 7;
        pxSet(bricks.ctx, x, y, mortarY || mortarX ? "#b5afa4" : brickShades[(x + row * 3) % brickShades.length]);
      }
    }
    blockTextures[BLOCK_BRICKS] = bricks.canvas;

    // 15. CHISELED STONE BRICKS
    let chiseled = makeTexCanvas();
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        let d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
        let c = "#828282";
        if (d > 6.5) c = "#525252";
        else if (d > 5.5) c = x < 8 || y < 8 ? "#a6a6a6" : "#666666";
        else if (d > 3.5 && d < 4.6) c = "#4d4d4d";
        else if (d < 2.6) c = x < 8 && y < 8 ? "#9e9e9e" : "#6b6b6b";
        pxSet(chiseled.ctx, x, y, c);
      }
    }
    blockTextures[BLOCK_CHISELED_STONE] = chiseled.canvas;

    // 16. CRAFTING TABLE
    let craft = makeTexCanvas();
    craft.ctx.drawImage(planks.canvas, 0, 0);
    for (let x = 0; x < 16; x++) {
      pxSet(craft.ctx, x, 0, "#5c3d22");
      pxSet(craft.ctx, x, 1, x % 4 === 0 ? "#4a3019" : "#9c6b3e");
      pxSet(craft.ctx, x, 2, "#734b29");
      pxSet(craft.ctx, x, 3, "#3d2612");
      if (x === 0 || x === 15) {
        for (let y = 0; y < 16; y++) pxSet(craft.ctx, x, y, "#4a3019");
      }
    }
    for (let y = 5; y <= 11; y++) {
      pxSet(craft.ctx, 4, y, y < 7 ? "#78350f" : "#cbd5e1");
      pxSet(craft.ctx, 5, y, y < 7 ? "#78350f" : "#94a3b8");
      pxSet(craft.ctx, 11, y, y < 8 ? "#64748b" : "#5c3d22");
    }
    pxSet(craft.ctx, 10, 6, "#94a3b8");
    pxSet(craft.ctx, 12, 6, "#94a3b8");
    blockTextures[BLOCK_CRAFTING_TABLE] = craft.canvas;

    // 17. CHEST
    let chest = makeTexCanvas();
    for (let y = 1; y < 16; y++) {
      for (let x = 1; x < 15; x++) {
        let isBorder = x === 1 || x === 14 || y === 1 || y === 15 || y === 6;
        pxSet(
          chest.ctx,
          x,
          y,
          isBorder ? "#2b1b0e" : (x + y) % 5 === 0 ? "#9e6b2b" : y < 6 ? "#c4883d" : "#b37932"
        );
      }
    }
    for (let y = 5; y <= 8; y++) {
      pxSet(chest.ctx, 7, y, y === 5 ? "#fffbeb" : "#facc15");
      pxSet(chest.ctx, 8, y, y === 8 ? "#ca8a04" : "#eab308");
    }
    blockTextures[BLOCK_CHEST] = chest.canvas;

    // 18. ANIMATED LAVA FRAMES
    let lavaPalette = ["#cf380a", "#e35612", "#f57f17", "#fcb426", "#ffe054"];
    lavaFrames = [];
    for (let f = 0; f < 4; f++) {
      let lf = makeTexCanvas();
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          let v =
            Math.sin((x + f * 2) * 0.55) +
            Math.cos((y - f * 1.5) * 0.65) +
            Math.sin((x + y + f * 2) * 0.4);
          let pIdx = Math.max(0, Math.min(4, Math.floor((v + 2.4) * 0.95)));
          pxSet(lf.ctx, x, y, lavaPalette[pIdx]);
        }
      }
      lavaFrames.push(lf.canvas);
    }
    blockTextures[BLOCK_LAVA] = lavaFrames[0];

    // 19. COBWEB
    let web = makeTexCanvas();
    for (let i = 0; i < 16; i++) {
      pxSet(web.ctx, i, i, i % 2 === 0 ? "#f1f5f9" : "#cbd5e1");
      pxSet(web.ctx, 15 - i, i, i % 2 === 0 ? "#f1f5f9" : "#cbd5e1");
      if (i >= 2 && i <= 13 && i % 2 === 0) {
        pxSet(web.ctx, 7, i, "#e2e8f0");
        pxSet(web.ctx, i, 7, "#e2e8f0");
      }
    }
    let ringCoords = [
      [5, 4], [6, 4], [8, 4], [9, 4],
      [4, 5], [4, 6], [4, 8], [4, 9],
      [11, 5], [11, 6], [11, 8], [11, 9],
      [5, 11], [6, 11], [8, 11], [9, 11],
    ];
    for (let i = 0; i < ringCoords.length; i++) {
      pxSet(web.ctx, ringCoords[i][0], ringCoords[i][1], "#cbd5e1");
    }
    blockTextures[BLOCK_COBWEB] = web.canvas;

    // 20. TORCH
    let torch = makeTexCanvas();
    for (let y = 7; y < 16; y++) {
      pxSet(torch.ctx, 7, y, y % 2 === 0 ? "#8c683a" : "#75552d");
      pxSet(torch.ctx, 8, y, y % 2 === 0 ? "#6e4f28" : "#593e1e");
    }
    pxSet(torch.ctx, 7, 6, "#d97706");
    pxSet(torch.ctx, 8, 6, "#b45309");
    pxSet(torch.ctx, 7, 5, "#fde047");
    pxSet(torch.ctx, 8, 5, "#f97316");
    pxSet(torch.ctx, 7, 4, "#ffffff");
    pxSet(torch.ctx, 8, 4, "#fde047");
    pxSet(torch.ctx, 7, 3, "#fb923c");
    blockTextures[BLOCK_TORCH] = torch.canvas;

    // 21. CAVE BACKWALLS
    bgTextures[BG_CAVE_STONE] = cloneDarkenedCanvas(stone.canvas, 0.62);
    bgTextures[BG_CAVE_DEEPSLATE] = cloneDarkenedCanvas(deepslate.canvas, 0.58);
    bgTextures[BG_OAK_PLANKS] = cloneDarkenedCanvas(planks.canvas, 0.45);
    bgTextures[BG_COBBLESTONE] = cloneDarkenedCanvas(cobble.canvas, 0.58);

    // 22. DIAMOND & EMERALD SPRITES
    diamondGemSprite = makeItemGem("#e0ffff", "#4aedd9", "#1aa396", "#0e6b62");
    emeraldGemSprite = makeItemGem("#d1fae5", "#17dd62", "#0ca043", "#065f28");
  }

  function makeItemGem(hi, main, shade, outline) {
    let g = makeTexCanvas();
    let rowsMask = [
      "......oooo......",
      "....ooMMMMoo....",
      "...oHHMMMMMMo...",
      "..oHHHMMMMSSSo..",
      "..oHHMMMMMMSSo..",
      ".oHHMMMMMMMMSSo.",
      ".oHMMMMMMMMMSSo.",
      ".oMMMMMMMMMMSSo.",
      "..oMMMMMMMMSSo..",
      "..oMMMMMMMSSSo..",
      "...oMMMMMSSSo...",
      "....ooSSSSoo....",
      "......oooo......",
    ];
    for (let y = 0; y < rowsMask.length; y++) {
      let line = rowsMask[y];
      for (let x = 0; x < 16; x++) {
        let ch = line[x];
        if (ch === "o") pxSet(g.ctx, x, y + 1, outline);
        else if (ch === "H") pxSet(g.ctx, x, y + 1, hi);
        else if (ch === "M") pxSet(g.ctx, x, y + 1, main);
        else if (ch === "S") pxSet(g.ctx, x, y + 1, shade);
      }
    }
    return g.canvas;
  }

  // ============================================================================
  // ENGINE & MULTI-ROBOT STATE
  // ============================================================================
  const CANVAS_EL = document.getElementById("craftbot-canvas");
  if (!CANVAS_EL) return;
  const CTX = CANVAS_EL.getContext("2d");
  const PREFERS_REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let ctx = CTX;
  let screenW = window.innerWidth;
  let screenH = window.innerHeight;
  let viewScale = screenW <= 640 ? 0.625 : 1;
  let viewportW = Math.ceil(screenW / viewScale);
  let viewportH = Math.ceil(screenH / viewScale);
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let cameraShiftY = 0;

  let cols = 0;
  let rows = 0;
  let grid = new Uint8Array(0);
  let bgGrid = new Uint8Array(0);
  let decorGrid = new Uint8Array(0);

  let padCol = 6;
  let villagerPostCol = 3;
  let shaftCol = 10;
  let caveFloorRow = 20;
  let lavaCols = [];
  let surfaceHeights = new Int32Array(0);

  let isPaused = PREFERS_REDUCED_MOTION;
  let isPlayground = false;
  let activeBrush = "tnt";
  let targetRobotSelection = "both"; // "both" | "hi3r" | "reki"
  let simTime = 0;

  // Weather & Environment Events
  let isNight = false;
  let nightBlend = 0;
  let isRaining = false;
  let lightningBolt = null;
  let ignitedTnts = [];

  let particles = [];
  let rainDrops = [];
  let stars = [];
  let fallingBlocks = [];
  let clouds = [];
  let mobs = [];

  let pointer = {
    x: -999,
    y: -999,
    inside: false,
    stillTimer: 0,
    lastMoveX: -999,
    lastMoveY: -999,
    HoverBackground: false,
  };

  function createRobotInstance(id, name, modelType, armUpper, armLower) {
    return {
      id: id,
      name: name,
      modelType: modelType, // "rover" (Hi3R-VLA) | "ur5" (REKI)
      armUpper: armUpper,
      armLower: armLower,
      x: 160,
      y: 100,
      vx: 0,
      vy: 0,
      facing: 1,
      onGround: false,
      wheelPhase: 0,
      squash: 0,
      blinkTimer: 2.2 + Math.random() * 2,
      blinkDuration: 0,
      eyeMood: "normal",
      heldBlock: BLOCK_AIR,
      shoulderX: 0,
      shoulderY: 0,
      eeX: 0,
      eeY: 0,
      eeTargetX: 0,
      eeTargetY: 0,
      gripperOpen: 0.3,
      promptText: name + ': "initializing..."',
      progress: 0,
      targetProgress: 0,
      alertText: "",
      alertType: "none",
      alertTimer: 0,
      taskName: "idle",
      planQueue: [],
      stepIndex: 0,
      totalSteps: 1,
      actionTimer: 0,
      stuckTimer: 0,
      lastX: 0,
      forceNextSlip: false,
      rollouts: [],
      rolloutTimer: 0,
      idleCooldown: 0.4,
      defenseCooldown: 0,
      rotationIdx: 0,
      episodeCount: 1,
      danceTimer: 0,
    };
  }

  let hi3rRobot = createRobotInstance("hi3r", "Hi3R-VLA", "rover", 18, 18);
  let rekiRobot = createRobotInstance("reki", "REKI", "ur5", 22, 20);
  let pointactRobot = createRobotInstance("pointact", "PointACT", "franka", 22, 20);
  let sawamRobot = createRobotInstance("sawam", "SA-WAM", "g1", 17, 16);
  let robots = [hi3rRobot, rekiRobot, pointactRobot, sawamRobot];

  function findClosestRobot(x, y) {
    let best = robots[0];
    let bestD = Infinity;
    for (let i = 0; i < robots.length; i++) {
      let d = Math.hypot(robots[i].x - x, robots[i].y - y);
      if (d < bestD) {
        bestD = d;
        best = robots[i];
      }
    }
    return best;
  }

  // ============================================================================
  // GRID HELPERS
  // ============================================================================
  function idx(c, r) {
    return r * cols + c;
  }

  function inBounds(c, r) {
    return c >= 0 && c < cols && r >= 0 && r < rows;
  }

  function getBlock(c, r) {
    if (c < 0 || c >= cols || r >= rows) return BLOCK_DEEPSLATE;
    if (r < 0) return BLOCK_AIR;
    return grid[idx(c, r)];
  }

  function setBlock(c, r, type) {
    if (!inBounds(c, r)) return;
    grid[idx(c, r)] = type;
  }

  function isSolid(c, r) {
    if (c < 0 || c >= cols || r >= rows) return true;
    if (r < 0) return false;
    let b = grid[idx(c, r)];
    return b !== BLOCK_AIR && Boolean(BLOCK_META[b] && BLOCK_META[b].solid);
  }

  function surfaceRowAt(c) {
    let clampedC = Math.max(0, Math.min(cols - 1, c));
    for (let r = 0; r < rows; r++) {
      if (isSolid(clampedC, r)) return r;
    }
    return rows - 1;
  }

  function caveGroundRowAt(c, startR) {
    let clampedC = Math.max(0, Math.min(cols - 1, c));
    for (let r = Math.max(2, startR); r < rows; r++) {
      if (isSolid(clampedC, r)) return r;
    }
    return rows - 1;
  }

  function initSkyProps() {
    clouds.length = 0;
    for (let i = 0; i < CLOUD_COUNT; i++) {
      clouds.push({
        x: Math.random() * viewportW,
        y: 52 + Math.random() * Math.min(150, viewportH * 0.22),
        blocks: 3 + Math.floor(Math.random() * 4),
        speed: 5 + Math.random() * 8,
      });
    }
    stars.length = 0;
    for (let i = 0; i < STAR_COUNT; i++) {
      stars.push({
        x: Math.floor((Math.random() * viewportW) / 2) * 2,
        y: Math.floor((44 + Math.random() * (viewportH * 0.55)) / 2) * 2,
        phase: Math.random() * 6.28,
        size: Math.random() < 0.25 ? 4 : 2,
      });
    }
  }

  // ============================================================================
  // MINECRAFT WORLD + LAVA & DIAMOND CAVE GENERATION
  // ============================================================================
  function plantOakTree(c, surfaceR) {
    if (c < 2 || c >= cols - 2 || surfaceR < 7) return;
    let trunkH = 3 + (c % 2);
    for (let h = 1; h <= trunkH; h++) {
      if (getBlock(c, surfaceR - h) === BLOCK_AIR) {
        setBlock(c, surfaceR - h, BLOCK_OAK_LOG);
      }
    }
    let crownBase = surfaceR - trunkH;
    let offsets = [
      [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0],
      [-2, -1], [-1, -1], [0, -1], [1, -1], [2, -1],
      [-1, -2], [0, -2], [1, -2],
    ];
    for (let k = 0; k < offsets.length; k++) {
      let dc = offsets[k][0];
      let dr = offsets[k][1];
      if (inBounds(c + dc, crownBase + dr) && getBlock(c + dc, crownBase + dr) === BLOCK_AIR) {
        setBlock(c + dc, crownBase + dr, BLOCK_OAK_LEAVES);
      }
    }
  }

  function buildVillagerHouse(postC, groundR) {
    for (let dc = -2; dc <= 1; dc++) {
      let c = postC + dc;
      if (!inBounds(c, groundR)) continue;
      setBlock(c, groundR, BLOCK_COBBLESTONE);
      for (let h = 1; h <= 3; h++) {
        if (inBounds(c, groundR - h)) {
          bgGrid[idx(c, groundR - h)] = h === 1 ? BG_COBBLESTONE : BG_OAK_PLANKS;
          setBlock(c, groundR - h, BLOCK_AIR);
        }
      }
    }
    if (inBounds(postC - 2, groundR - 1)) {
      setBlock(postC - 2, groundR - 1, BLOCK_OAK_LOG);
      setBlock(postC - 2, groundR - 2, BLOCK_OAK_LOG);
      setBlock(postC - 2, groundR - 3, BLOCK_OAK_LOG);
    }
    if (inBounds(postC + 1, groundR - 1)) {
      setBlock(postC + 1, groundR - 1, BLOCK_OAK_LOG);
      setBlock(postC + 1, groundR - 2, BLOCK_OAK_LOG);
      setBlock(postC + 1, groundR - 3, BLOCK_OAK_LOG);
    }
    for (let dc = -3; dc <= 2; dc++) {
      let c = postC + dc;
      let roofR = dc >= -2 && dc <= 1 ? groundR - 4 : groundR - 3;
      if (inBounds(c, roofR)) {
        setBlock(c, roofR, BLOCK_OAK_LOG);
      }
    }
    if (inBounds(postC - 1, groundR - 1)) setBlock(postC - 1, groundR - 1, BLOCK_CRAFTING_TABLE);
    if (inBounds(postC, groundR - 1)) setBlock(postC, groundR - 1, BLOCK_CHEST);
    if (inBounds(postC, groundR - 3)) setBlock(postC, groundR - 3, BLOCK_TORCH);
  }

  function buildWorld(preserveRobots) {
    cols = Math.max(16, Math.ceil(viewportW / TILE_SIZE));
    rows = Math.max(16, Math.ceil(viewportH / TILE_SIZE));
    grid = new Uint8Array(cols * rows);
    bgGrid = new Uint8Array(cols * rows);
    decorGrid = new Uint8Array(cols * rows);
    lavaCols = [];
    ignitedTnts = [];

    let marginPixels = Math.max(0, (viewportW - CONTENT_MAX_WIDTH) / 2);
    let marginCols = Math.max(4, Math.floor(marginPixels / TILE_SIZE));

    let baseElevation = Math.max(7, Math.min(9, Math.floor(rows * 0.3)));
    surfaceHeights = new Int32Array(cols);

    for (let c = 0; c < cols; c++) {
      let h = baseElevation;
      if (c < marginCols + 3) {
        let t = 1 - c / Math.max(1, marginCols + 3);
        h = baseElevation + Math.round(t * 2.0 + Math.sin(c * 0.7) * 0.4);
      } else if (c >= cols - marginCols - 3) {
        let t = (c - (cols - marginCols - 4)) / Math.max(1, marginCols + 3);
        h = baseElevation + Math.round(t * 2.4 + Math.cos(c * 0.65) * 0.5);
      } else {
        h = baseElevation + Math.round(Math.sin(c * 0.35) * 0.7);
      }
      surfaceHeights[c] = Math.max(7, Math.min(rows - 8, h));
    }

    for (let pass = 0; pass < 4; pass++) {
      for (let c = 1; c < cols; c++) {
        if (surfaceHeights[c] - surfaceHeights[c - 1] > 1) surfaceHeights[c] = surfaceHeights[c - 1] + 1;
        if (surfaceHeights[c - 1] - surfaceHeights[c] > 1) surfaceHeights[c - 1] = surfaceHeights[c - 1] + 1;
      }
    }

    villagerPostCol = Math.max(3, Math.min(5, Math.floor(cols * 0.08)));
    padCol = Math.min(cols - 8, villagerPostCol + 3);
    let postHeight = surfaceHeights[padCol];
    for (let c = Math.max(1, villagerPostCol - 2); c <= padCol + 2; c++) {
      surfaceHeights[c] = postHeight;
    }

    shaftCol = Math.min(cols - 9, padCol + 3);

    for (let c = 0; c < cols; c++) {
      let topRow = rows - surfaceHeights[c];
      for (let r = topRow; r < rows; r++) {
        bgGrid[idx(c, r)] = r >= rows - 4 ? BG_CAVE_DEEPSLATE : BG_CAVE_STONE;
        if (r === topRow) {
          setBlock(c, r, c === padCol ? BLOCK_CHISELED_STONE : BLOCK_GRASS);
        } else if (r <= topRow + 1) {
          setBlock(c, r, BLOCK_DIRT);
        } else if (r >= rows - 3) {
          setBlock(c, r, BLOCK_DEEPSLATE);
        } else {
          setBlock(c, r, BLOCK_STONE);
        }
      }
    }

    // Carve subterranean cavern
    caveFloorRow = rows - 2;
    let caveLeft = Math.max(2, villagerPostCol - 2);
    let caveRight = cols - 3;

    for (let c = caveLeft; c <= caveRight; c++) {
      let surfR = rows - surfaceHeights[c];
      let ceilingR = Math.max(surfR + 2, rows - 6 + (c % 5 === 0 ? 1 : 0));
      let floorR = caveFloorRow;
      if (Math.sin(c * 0.55 + 1.2) > 0.72 && Math.abs(c - shaftCol) > 4) {
        floorR = caveFloorRow - 1;
      }
      for (let r = ceilingR; r < floorR; r++) {
        setBlock(c, r, BLOCK_AIR);
      }
      if (c % 8 === 2 && getBlock(c, floorR - 1) === BLOCK_AIR && isSolid(c, floorR)) {
        decorGrid[idx(c, floorR - 1)] = c % 16 === 2 ? DECOR_RED_MUSHROOM : DECOR_BROWN_MUSHROOM;
      }
    }

    // Stepped cobblestone & oak mineshaft
    let surfStartR = rows - surfaceHeights[shaftCol];
    let stepDepth = caveFloorRow - surfStartR;
    for (let s = 0; s <= stepDepth; s++) {
      let sc = shaftCol + s;
      if (sc >= cols - 3) break;
      let stepFloorR = Math.min(caveFloorRow, surfStartR + s);
      for (let hr = 1; hr <= 4; hr++) {
        if (inBounds(sc, stepFloorR - hr)) {
          setBlock(sc, stepFloorR - hr, BLOCK_AIR);
          if (stepFloorR - hr >= surfStartR) {
            bgGrid[idx(sc, stepFloorR - hr)] = BG_OAK_PLANKS;
          }
        }
      }
      if (inBounds(sc, stepFloorR)) {
        setBlock(sc, stepFloorR, s === 0 ? BLOCK_OAK_PLANKS : BLOCK_COBBLESTONE);
      }
      if (s > 0 && s % 3 === 0 && inBounds(sc, stepFloorR - 2)) {
        setBlock(sc, stepFloorR - 2, BLOCK_TORCH);
      }
    }

    // Obsidian-rimmed molten Lava pools
    let leftLavaStart = Math.max(2, villagerPostCol - 2);
    let leftLavaEnd = Math.min(padCol - 1, leftLavaStart + 2);
    let rightLavaStart = Math.min(cols - 8, Math.max(shaftCol + stepDepth + 3, Math.floor(cols * 0.58)));
    let rightLavaEnd = Math.min(cols - 4, rightLavaStart + 3);

    let lavaRanges = [
      [leftLavaStart, leftLavaEnd],
      [rightLavaStart, rightLavaEnd],
    ];

    for (let rngIdx = 0; rngIdx < lavaRanges.length; rngIdx++) {
      let l0 = lavaRanges[rngIdx][0];
      let l1 = lavaRanges[rngIdx][1];
      if (l1 < l0) continue;
      if (inBounds(l0 - 1, rows - 2)) setBlock(l0 - 1, rows - 2, BLOCK_OBSIDIAN);
      if (inBounds(l1 + 1, rows - 2)) setBlock(l1 + 1, rows - 2, BLOCK_OBSIDIAN);

      for (let lc = l0; lc <= l1; lc++) {
        setBlock(lc, rows - 3, BLOCK_AIR);
        setBlock(lc, rows - 2, BLOCK_LAVA);
        setBlock(lc, rows - 1, BLOCK_OBSIDIAN);
        lavaCols.push(lc);
      }
      if (l1 - l0 >= 3) {
        let midC = Math.floor((l0 + l1) * 0.5);
        setBlock(midC, rows - 3, BLOCK_COBBLESTONE);
      }
    }

    // Minecraft Ores
    for (let c = 2; c < cols - 2; c++) {
      for (let r = rows - surfaceHeights[c] + 1; r < rows - 1; r++) {
        let b = getBlock(c, r);
        if (b !== BLOCK_STONE && b !== BLOCK_DEEPSLATE) continue;
        let exposed =
          getBlock(c, r - 1) === BLOCK_AIR ||
          getBlock(c, r + 1) === BLOCK_AIR ||
          getBlock(c - 1, r) === BLOCK_AIR ||
          getBlock(c + 1, r) === BLOCK_AIR;
        if (!exposed) continue;

        let hash = Math.abs(Math.sin(c * 12.9898 + r * 78.233) * 43758.5453) % 1;
        if (b === BLOCK_STONE) {
          if (hash < 0.16) setBlock(c, r, BLOCK_COAL_ORE);
          else if (hash < 0.28) setBlock(c, r, BLOCK_GOLD_ORE);
        } else {
          if (hash < 0.18) setBlock(c, r, BLOCK_DIAMOND_ORE);
          else if (hash < 0.26) setBlock(c, r, BLOCK_EMERALD_ORE);
          else if (hash < 0.34) setBlock(c, r, BLOCK_REDSTONE_ORE);
        }
      }
    }

    let guaranteedDiamonds = [
      Math.min(cols - 5, shaftCol + stepDepth + 1),
      Math.min(cols - 4, rightLavaEnd + 2),
      Math.max(3, padCol),
    ];
    for (let gi = 0; gi < guaranteedDiamonds.length; gi++) {
      let dc = guaranteedDiamonds[gi];
      if (!lavaCols.includes(dc) && inBounds(dc, caveFloorRow - 1)) {
        setBlock(dc, caveFloorRow - 1, BLOCK_DIAMOND_ORE);
      }
    }

    for (let c = caveLeft + 2; c < caveRight - 2; c += 6) {
      for (let r = rows - surfaceHeights[c] + 2; r < caveFloorRow - 1; r++) {
        if (getBlock(c, r) === BLOCK_AIR && isSolid(c, r - 1)) {
          if (c % 12 === (caveLeft + 2) % 12) {
            setBlock(c, r, BLOCK_COBWEB);
          } else {
            setBlock(c, r + 1 < caveFloorRow ? r + 1 : r, BLOCK_TORCH);
          }
          break;
        }
      }
    }

    buildVillagerHouse(villagerPostCol, rows - surfaceHeights[villagerPostCol]);

    let treeCandidates = [Math.floor(cols * 0.46), cols - 3, cols - 7];
    for (let ti = 0; ti < treeCandidates.length; ti++) {
      let tc = treeCandidates[ti];
      if (
        tc >= 2 &&
        tc < cols - 2 &&
        Math.abs(tc - villagerPostCol) > 3 &&
        Math.abs(tc - padCol) > 2 &&
        (tc < shaftCol - 1 || tc > shaftCol + 6)
      ) {
        plantOakTree(tc, surfaceRowAt(tc));
      }
    }

    for (let c = 1; c < cols - 1; c++) {
      let sr = surfaceRowAt(c);
      if (getBlock(c, sr) === BLOCK_GRASS && getBlock(c, sr - 1) === BLOCK_AIR) {
        let rHash = (c * 37) % 11;
        if (rHash === 1 || rHash === 5) decorGrid[idx(c, sr - 1)] = DECOR_TALL_GRASS;
        else if (rHash === 3) decorGrid[idx(c, sr - 1)] = DECOR_POPPY;
        else if (rHash === 8) decorGrid[idx(c, sr - 1)] = DECOR_DANDELION;
      }
    }

    scatterMinecraftBlocks(5);
    spawnWorldMobs();

    // Place all 4 robots well-spaced across the world!
    let hi3rCol = preserveRobots
      ? Math.max(2, Math.min(cols - 3, Math.floor(hi3rRobot.x / TILE_SIZE)))
      : padCol + 1;
    let rekiCol = preserveRobots
      ? Math.max(2, Math.min(cols - 3, Math.floor(rekiRobot.x / TILE_SIZE)))
      : Math.min(cols - 6, Math.max(shaftCol + 6, Math.floor(cols * 0.42)));
    let pointactCol = preserveRobots
      ? Math.max(2, Math.min(cols - 3, Math.floor(pointactRobot.x / TILE_SIZE)))
      : Math.min(cols - 5, Math.max(shaftCol + 8, Math.floor(cols * 0.64)));
    let sawamCol = preserveRobots
      ? Math.max(2, Math.min(cols - 3, Math.floor(sawamRobot.x / TILE_SIZE)))
      : Math.min(cols - 4, Math.max(shaftCol + 10, Math.floor(cols * 0.84)));

    placeRobotAtCol(hi3rRobot, hi3rCol);
    placeRobotAtCol(rekiRobot, rekiCol);
    placeRobotAtCol(pointactRobot, pointactCol);
    placeRobotAtCol(sawamRobot, sawamCol);
    pointactRobot.facing = -1;
    sawamRobot.facing = -1;
  }

  function placeRobotAtCol(rb, col) {
    let sr = surfaceRowAt(col);
    rb.x = (col + 0.5) * TILE_SIZE;
    rb.y = sr * TILE_SIZE;
    rb.vx = 0;
    rb.vy = 0;
    rb.onGround = true;
    rb.eeX = rb.x + rb.facing * 18;
    rb.eeY = rb.y - 26;
    rb.eeTargetX = rb.eeX;
    rb.eeTargetY = rb.eeY;
  }

  function scatterMinecraftBlocks(count) {
    let placed = 0;
    let attempts = 0;
    while (placed < count && attempts < 60) {
      attempts++;
      let c = 2 + Math.floor(Math.random() * (cols - 4));
      if (
        Math.abs(c - padCol) <= 1 ||
        Math.abs(c - villagerPostCol) <= 2 ||
        (c >= shaftCol && c <= shaftCol + 6)
      ) {
        continue;
      }
      let sr = surfaceRowAt(c);
      if (sr <= 4 || getBlock(c, sr - 1) !== BLOCK_AIR) continue;
      let bType = STACKABLE_MC_BLOCKS[placed % STACKABLE_MC_BLOCKS.length];
      setBlock(c, sr - 1, bType);
      decorGrid[idx(c, sr - 1)] = DECOR_NONE;
      placed++;
    }
  }

  // ============================================================================
  // WORLD EVENTS: NIGHT, RAIN, LIGHTNING, MOB SPAWNS, SUPPLY DROP & TNT!
  // ============================================================================
  function triggerWorldEvent(eventName) {
    if (eventName === "toggle_night") {
      isNight = !isNight;
      syncEventButtonState("toggle_night", isNight);
      return;
    }

    if (eventName === "toggle_rain") {
      isRaining = !isRaining;
      if (isRaining && rainDrops.length === 0) {
        for (let i = 0; i < MAX_RAIN_DROPS; i++) {
          rainDrops.push({
            x: Math.random() * viewportW,
            y: Math.random() * viewportH,
            speed: 520 + Math.random() * 180,
          });
        }
      }
      syncEventButtonState("toggle_rain", isRaining);
      return;
    }

    if (eventName === "lightning") {
      let targetCol = 3 + Math.floor(Math.random() * (cols - 6));
      let hitRow = surfaceRowAt(targetCol);
      let hitX = (targetCol + 0.5) * TILE_SIZE;
      let hitY = hitRow * TILE_SIZE;
      let segments = [];
      let curX = hitX + (Math.random() - 0.5) * 60;
      let curY = 0;
      while (curY < hitY) {
        let nextY = Math.min(hitY, curY + 22 + Math.random() * 24);
        let nextX = nextY >= hitY ? hitX : curX + (Math.random() - 0.5) * 38;
        segments.push({ x0: curX, y0: curY, x1: nextX, y1: nextY });
        curX = nextX;
        curY = nextY;
      }
      lightningBolt = { segments: segments, timer: 0.42 };
      spawnParticles(hitX, hitY - 4, "#fef08a", 22, 1.3);
      spawnParticles(hitX, hitY - 4, "#38bdf8", 12, 1.1);
      // Knock nearby zombies if struck!
      for (let i = 0; i < mobs.length; i++) {
        if (Math.abs(mobs[i].x - hitX) < 85 && mobs[i].type === "zombie") {
          mobs[i].vy = -310;
          mobs[i].hurtTimer = 0.8;
          mobs[i].bubbleText = "ZAP!! ⚡";
          mobs[i].bubbleTimer = 1.6;
        }
      }
      return;
    }

    if (eventName === "spawn_zombie") {
      // Spawn 2 Zombies so both Hi3R-VLA and REKI can jump into action!
      for (let k = 0; k < 2; k++) {
        let zc = 4 + Math.floor(Math.random() * (cols - 8));
        let wx = (zc + 0.5) * TILE_SIZE;
        let wy = 90 + k * 25;
        mobs.push({
          type: "zombie",
          x: wx,
          y: wy,
          vx: Math.random() < 0.5 ? -36 : 36,
          vy: 0,
          facing: -1,
          onGround: false,
          walkPhase: 0,
          aiTimer: 1.5,
          bubbleText: "Bruuhhh! 🧟",
          bubbleTimer: 2.2,
          hurtTimer: 0,
        });
        spawnParticles(wx, wy, "#5b8c3e", 12, 0.9);
      }
      return;
    }

    if (eventName === "spawn_spider") {
      let sc = 4 + Math.floor(Math.random() * (cols - 8));
      let ceilR = findCaveCeilingAt(sc);
      let sp = createSpiderMob(sc, ceilR);
      mobs.push(sp);
      spawnParticles(sp.x, sp.y, "#dc2626", 12, 0.8);
      return;
    }

    if (eventName === "spawn_pnj") {
      let vc = Math.max(3, Math.min(cols - 4, villagerPostCol + Math.floor(Math.random() * 8)));
      let wx = (vc + 0.5) * TILE_SIZE;
      let wy = 110;
      mobs.push({
        type: "villager",
        x: wx,
        y: wy,
        vx: 0,
        vy: 0,
        facing: 1,
        onGround: false,
        walkPhase: 0,
        aiTimer: 1.5,
        homeX: wx,
        bubbleText: "Hrmm! 👋",
        bubbleTimer: 2.8,
        panicTimer: 0,
        emeralds: 0,
      });
      spawnParticles(wx, wy, "#17dd62", 14, 0.9);
      return;
    }

    if (eventName === "supply_drop") {
      let dropTypes = [
        BLOCK_TNT,
        BLOCK_BOOKSHELF,
        BLOCK_GOLD_BLOCK,
        BLOCK_DIAMOND_BLOCK,
        BLOCK_BRICKS,
      ];
      for (let i = 0; i < 5; i++) {
        let dc = 3 + Math.floor(((i + 0.5) / 5) * (cols - 6));
        if (Math.abs(dc - villagerPostCol) <= 2) dc += 4;
        spawnFallingBlock(
          (dc + 0.5) * TILE_SIZE,
          70 + i * 18,
          (Math.random() - 0.5) * 35,
          20,
          dropTypes[i % dropTypes.length],
          false,
          null
        );
      }
      return;
    }

    if (eventName === "detonate_tnt") {
      let foundAny = false;
      for (let c = 1; c < cols - 1; c++) {
        for (let r = 1; r < rows - 1; r++) {
          if (getBlock(c, r) === BLOCK_TNT) {
            setBlock(c, r, BLOCK_AIR);
            ignitedTnts.push({
              x: (c + 0.5) * TILE_SIZE,
              y: (r + 0.5) * TILE_SIZE,
              vy: -150,
              fuse: 1.05 + Math.random() * 0.35,
            });
            foundAny = true;
          }
        }
      }
      // If no TNT on map, drop a lit TNT right in the center meadow!
      if (!foundAny) {
        let mc = Math.floor(cols * 0.52);
        ignitedTnts.push({
          x: (mc + 0.5) * TILE_SIZE,
          y: 120,
          vy: 0,
          fuse: 1.35,
        });
      }
    }
  }

  function syncEventButtonState(eventName, active) {
    document.querySelectorAll('[data-vla-event="' + eventName + '"]').forEach(function (btn) {
      btn.classList.toggle("is-active", active);
      if (eventName === "toggle_night") {
        btn.textContent = active ? "☀ Day" : "🌙 Night";
      } else if (eventName === "toggle_rain") {
        btn.textContent = active ? "⛅ Stop Rain" : "🌧 Rain";
      }
    });
  }

  function updateWeatherAndExplosions(dt) {
    let targetNight = isNight ? 1 : 0;
    nightBlend += (targetNight - nightBlend) * Math.min(1, dt * 3.2);

    if (lightningBolt) {
      lightningBolt.timer -= dt;
      if (lightningBolt.timer <= 0) lightningBolt = null;
    }

    if (isRaining) {
      for (let i = 0; i < rainDrops.length; i++) {
        let rd = rainDrops[i];
        rd.x -= 95 * dt;
        rd.y += rd.speed * dt;
        let rc = Math.floor(rd.x / TILE_SIZE);
        let rr = Math.floor(rd.y / TILE_SIZE);
        if (rd.y > viewportH || (inBounds(rc, rr) && isSolid(rc, rr))) {
          if (inBounds(rc, rr) && isSolid(rc, rr) && Math.random() < 0.22) {
            spawnParticles(rd.x, rr * TILE_SIZE, "#60a5fa", 1, 0.35);
          }
          rd.x = Math.random() * (viewportW + 120);
          rd.y = -10 - Math.random() * 80;
        }
      }
    }

    // Update lit TNT fuses & explosions!
    for (let i = ignitedTnts.length - 1; i >= 0; i--) {
      let tnt = ignitedTnts[i];
      tnt.vy += GRAVITY * dt;
      tnt.y += tnt.vy * dt;
      let tc = Math.max(1, Math.min(cols - 2, Math.floor(tnt.x / TILE_SIZE)));
      let underR = Math.floor((tnt.y + TILE_SIZE * 0.45) / TILE_SIZE);
      if (underR >= 0 && isSolid(tc, underR)) {
        tnt.y = (underR - 0.45) * TILE_SIZE;
        tnt.vy *= -0.3;
      }
      tnt.fuse -= dt;
      if (Math.random() < 0.4) {
        spawnParticles(tnt.x, tnt.y - 16, "#f8fafc", 1, 0.4);
      }
      if (tnt.fuse <= 0) {
        // BOOM! Classic Minecraft crater (sparing bedrock, obsidian, villager house & stone altar)
        let centerC = Math.floor(tnt.x / TILE_SIZE);
        let centerR = Math.floor(tnt.y / TILE_SIZE);
        for (let dc = -1; dc <= 1; dc++) {
          for (let dr = -1; dr <= 1; dr++) {
            let bc = centerC + dc;
            let br = centerR + dr;
            if (!inBounds(bc, br) || br >= rows - 2) continue;
            if (Math.abs(bc - villagerPostCol) <= 2 || bc === padCol) continue;
            let b = getBlock(bc, br);
            if (b !== BLOCK_AIR && BLOCK_META[b] && BLOCK_META[b].breakable) {
              setBlock(bc, br, BLOCK_AIR);
              decorGrid[idx(bc, br)] = DECOR_NONE;
            }
          }
        }
        spawnParticles(tnt.x, tnt.y, "#f97316", 22, 1.4);
        spawnParticles(tnt.x, tnt.y, "#fef08a", 16, 1.2);
        spawnParticles(tnt.x, tnt.y, "#e5e7eb", 14, 1.1);
        ignitedTnts.splice(i, 1);
      }
    }
  }

  // ============================================================================
  // MINECRAFT MOBS: VILLAGER (PNJ), ZOMBIE & CAVE SPIDER
  // ============================================================================
  function findCaveCeilingAt(c) {
    let surfR = rows - surfaceHeights[Math.max(0, Math.min(cols - 1, c))];
    for (let r = surfR + 1; r < rows - 2; r++) {
      if (getBlock(c, r) === BLOCK_AIR || getBlock(c, r) === BLOCK_COBWEB) {
        return r;
      }
    }
    return rows - 5;
  }

  function spawnWorldMobs() {
    mobs = [];

    let vCol = Math.max(2, villagerPostCol);
    let vRow = surfaceRowAt(vCol);
    mobs.push({
      type: "villager",
      x: (vCol + 0.5) * TILE_SIZE,
      y: vRow * TILE_SIZE,
      vx: 0,
      vy: 0,
      facing: 1,
      onGround: true,
      walkPhase: 0,
      aiTimer: 1.5,
      homeX: (vCol + 0.5) * TILE_SIZE,
      bubbleText: "Hrmm! 💎?",
      bubbleTimer: 3.2,
      panicTimer: 0,
      emeralds: 0,
    });

    // Guardian — Towering Minecraft Iron Golem protecting the village!
    let golemCol = Math.min(cols - 5, padCol + 2);
    let golemRow = surfaceRowAt(golemCol);
    mobs.push({
      type: "golem",
      name: "Guardian",
      x: (golemCol + 0.5) * TILE_SIZE,
      y: golemRow * TILE_SIZE,
      vx: 22,
      vy: 0,
      facing: 1,
      onGround: true,
      walkPhase: 0,
      aiTimer: 2.2,
      homeX: (golemCol + 0.5) * TILE_SIZE,
      bubbleText: "Patrolling village 🛡️",
      bubbleTimer: 2.8,
      hurtTimer: 0,
      attackAnim: 0,
      poppyTimer: 0,
    });

    let zCol = Math.min(cols - 6, Math.max(shaftCol + 6, Math.floor(cols * 0.44)));
    if (lavaCols.includes(zCol)) zCol = Math.max(4, zCol - 3);
    let zFloor = caveGroundRowAt(zCol, rows - 5);
    mobs.push({
      type: "zombie",
      x: (zCol + 0.5) * TILE_SIZE,
      y: zFloor * TILE_SIZE,
      vx: -34,
      vy: 0,
      facing: -1,
      onGround: true,
      walkPhase: 0,
      aiTimer: 2.0,
      bubbleText: "",
      bubbleTimer: 0,
      hurtTimer: 0,
    });

    if (cols >= 28) {
      let z2Col = cols - 5;
      let z2Row = surfaceRowAt(z2Col);
      mobs.push({
        type: "zombie",
        x: (z2Col + 0.5) * TILE_SIZE,
        y: z2Row * TILE_SIZE,
        vx: -30,
        vy: 0,
        facing: -1,
        onGround: true,
        walkPhase: 1.4,
        aiTimer: 2.8,
        bubbleText: "",
        bubbleTimer: 0,
        hurtTimer: 0,
      });
    }

    let s1Col = Math.max(3, padCol - 1);
    mobs.push(createSpiderMob(s1Col, findCaveCeilingAt(s1Col)));

    let s2Col = Math.min(cols - 5, Math.floor(cols * 0.66));
    mobs.push(createSpiderMob(s2Col, findCaveCeilingAt(s2Col)));
  }

  function createSpiderMob(c, ceilR) {
    let anchorY = ceilR * TILE_SIZE + 6;
    return {
      type: "spider",
      x: (c + 0.5) * TILE_SIZE,
      y: anchorY + 18,
      anchorY: anchorY,
      rappelLen: 18,
      targetRappel: 44,
      vx: 38,
      vy: 0,
      facing: 1,
      legPhase: Math.random() * 6,
      state: "rappel",
      stateTimer: 2.2 + Math.random() * 2,
      minCol: Math.max(2, c - 4),
      maxCol: Math.min(cols - 3, c + 4),
    };
  }

  function updateMobs(dt) {
    for (let i = 0; i < mobs.length; i++) {
      let m = mobs[i];
      if (m.bubbleTimer > 0) m.bubbleTimer -= dt;
      if (m.hurtTimer > 0) m.hurtTimer -= dt;

      if (m.type === "spider") {
        m.stateTimer -= dt;
        m.legPhase += dt * (m.state === "crawl" ? 14 : 5);
        let curCol = Math.max(2, Math.min(cols - 3, Math.floor(m.x / TILE_SIZE)));
        let ceilR = findCaveCeilingAt(curCol);
        m.anchorY = ceilR * TILE_SIZE + 5;

        if (m.state === "crawl") {
          m.rappelLen += (4 - m.rappelLen) * Math.min(1, dt * 6);
          m.x += m.vx * dt;
          m.facing = m.vx >= 0 ? 1 : -1;
          let nextCol = Math.floor((m.x + m.facing * 12) / TILE_SIZE);
          if (nextCol <= m.minCol || nextCol >= m.maxCol || isSolid(nextCol, ceilR)) {
            m.vx *= -1;
          }
          if (m.stateTimer <= 0) {
            m.state = "rappel";
            let floorR = caveGroundRowAt(curCol, ceilR + 1);
            let maxDrop = Math.max(12, (floorR - ceilR - 1) * TILE_SIZE - 10);
            m.targetRappel = Math.min(maxDrop, 22 + Math.random() * 52);
            m.stateTimer = 2.4 + Math.random() * 2.2;
          }
        } else {
          m.rappelLen += (m.targetRappel - m.rappelLen) * Math.min(1, dt * 3.2);
          if (m.stateTimer <= 0) {
            m.state = "crawl";
            m.vx = (Math.random() < 0.5 ? -1 : 1) * (36 + Math.random() * 18);
            m.stateTimer = 2.0 + Math.random() * 2.5;
          }
        }
        m.y = m.anchorY + m.rappelLen;
        continue;
      }

      if (m.type === "golem") {
        if (m.attackAnim > 0) m.attackAnim = Math.max(0, m.attackAnim - dt * 2.6);
        if (m.poppyTimer > 0) m.poppyTimer -= dt;

        // Iron Golem hunts nearby zombies on its elevation band and flings them sky-high!
        let targetZ = findClosestMob(m.x, m.y, "zombie", 220);
        if (targetZ && Math.abs(targetZ.y - m.y) < TILE_SIZE * 4 && targetZ.hurtTimer <= 0) {
          let zDir = targetZ.x >= m.x ? 1 : -1;
          m.facing = zDir;
          m.vx = zDir * 82;
          if (Math.hypot(targetZ.x - m.x, targetZ.y - m.y) < 42) {
            m.vx = 0;
            m.attackAnim = 1.0;
            m.bubbleText = "Threat detected! Yeet! 💥";
            m.bubbleTimer = 2.0;
            targetZ.vx = zDir * 215;
            targetZ.vy = -485; // Classic Minecraft Iron Golem sky-fling!
            targetZ.hurtTimer = 1.0;
            targetZ.bubbleText = "Aaaah!! 💫";
            targetZ.bubbleTimer = 1.6;
            spawnParticles(targetZ.x, targetZ.y - 20, "#e5e7eb", 16, 1.15);
          }
        } else {
          m.aiTimer -= dt;
          if (m.aiTimer <= 0) {
            m.aiTimer = 2.4 + Math.random() * 2.6;
            let distHome = m.homeX - m.x;
            if (Math.abs(distHome) > TILE_SIZE * 6) {
              m.vx = Math.sign(distHome) * 28;
            } else if (Math.random() < 0.48) {
              m.vx = 0;
              // Classic Minecraft Iron Golem easter egg: offer a red poppy to nearby Villager!
              let nearV = findClosestMob(m.x, m.y, "villager", 110);
              if (nearV && Math.random() < 0.6) {
                m.facing = nearV.x >= m.x ? 1 : -1;
                m.poppyTimer = 2.6;
                m.bubbleText = "Offering poppy 🌹";
                m.bubbleTimer = 2.4;
                if (nearV.bubbleTimer <= 0) {
                  nearV.bubbleText = "Hrmm! 🌹";
                  nearV.bubbleTimer = 2.2;
                }
              }
            } else {
              m.vx = (Math.random() < 0.5 ? -1 : 1) * 26;
            }
            if (Math.abs(m.vx) > 1) m.facing = m.vx >= 0 ? 1 : -1;
          }
        }
      } else if (m.type === "villager") {
        let nearestZombie = findClosestMob(m.x, m.y, "zombie", 150);
        if (nearestZombie && Math.abs(nearestZombie.y - m.y) < TILE_SIZE * 3) {
          let fleeDir = m.x >= nearestZombie.x ? 1 : -1;
          m.vx = fleeDir * 72;
          m.facing = fleeDir;
          if (m.panicTimer <= 0) {
            m.bubbleText = "Hrmm!! 🧟 Help!";
            m.bubbleTimer = 1.8;
            m.panicTimer = 2.4;
          }
          let defender = findClosestRobot(nearestZombie.x, nearestZombie.y);
          if (defender.defenseCooldown <= 0 && defender.taskName !== "defend_village") {
            triggerGuardianZombieDefense(defender, nearestZombie);
          }
        } else {
          if (m.panicTimer > 0) m.panicTimer -= dt;
          m.aiTimer -= dt;
          if (m.aiTimer <= 0) {
            m.aiTimer = 2.0 + Math.random() * 2.8;
            let distHome = m.homeX - m.x;
            if (Math.abs(distHome) > TILE_SIZE * 3) {
              m.vx = Math.sign(distHome) * 34;
            } else if (Math.random() < 0.55) {
              m.vx = 0;
              if (Math.random() < 0.42 && m.bubbleTimer <= 0) {
                m.bubbleText = VILLAGER_QUIPS[Math.floor(Math.random() * VILLAGER_QUIPS.length)];
                m.bubbleTimer = 2.8;
              }
            } else {
              m.vx = (Math.random() < 0.5 ? -1 : 1) * 30;
            }
            if (Math.abs(m.vx) > 1) m.facing = m.vx >= 0 ? 1 : -1;
          }
        }
      } else if (m.type === "zombie") {
        m.aiTimer -= dt;
        let aggroRange = isNight ? 260 : 185;
        let zSpeed = isNight ? 56 : 42;
        let targetEntity = null;
        let villagerNear = findClosestMob(m.x, m.y, "villager", aggroRange);
        if (villagerNear && Math.abs(villagerNear.y - m.y) < TILE_SIZE * 4) {
          targetEntity = villagerNear;
        } else {
          for (let ri = 0; ri < robots.length; ri++) {
            let rb = robots[ri];
            if (
              Math.hypot(rb.x - m.x, rb.y - m.y) < aggroRange &&
              Math.abs(rb.y - m.y) < TILE_SIZE * 3.5
            ) {
              targetEntity = rb;
              break;
            }
          }
        }

        if (m.hurtTimer <= 0) {
          if (targetEntity) {
            let dir = targetEntity.x >= m.x ? 1 : -1;
            m.facing = dir;
            m.vx = dir * zSpeed;
            if (Math.random() < 0.009 && m.bubbleTimer <= 0) {
              m.bubbleText = "Bruuhhh...";
              m.bubbleTimer = 1.6;
            }
          } else if (m.aiTimer <= 0) {
            m.aiTimer = 2.2 + Math.random() * 2.5;
            m.vx = (Math.random() < 0.5 ? -1 : 1) * 28;
            m.facing = m.vx >= 0 ? 1 : -1;
          }
        }

        for (let ri = 0; ri < robots.length; ri++) {
          let rb = robots[ri];
          if (Math.hypot(rb.x - m.x, rb.y - m.y) < 36 && m.hurtTimer <= 0) {
            bonkZombie(rb, m);
          }
        }
      }

      let nextX = m.x + m.vx * dt;
      let dir = m.vx >= 0 ? 1 : -1;
      let aheadCol = Math.floor((nextX + dir * 10) / TILE_SIZE);
      let footRow = Math.floor((m.y - 3) / TILE_SIZE);

      let lavaAhead =
        m.hurtTimer <= 0 &&
        (getBlock(aheadCol, footRow) === BLOCK_LAVA ||
          getBlock(aheadCol, footRow + 1) === BLOCK_LAVA);

      if (aheadCol <= 1 || aheadCol >= cols - 2 || lavaAhead) {
        m.vx *= -1;
        m.facing = m.vx >= 0 ? 1 : -1;
      } else if (isSolid(aheadCol, footRow)) {
        if (
          m.onGround &&
          !isSolid(aheadCol, footRow - 1) &&
          !isSolid(aheadCol, footRow - 2)
        ) {
          m.x = nextX;
          m.y = footRow * TILE_SIZE;
        } else if (m.onGround && !isSolid(aheadCol, footRow - 2) && m.type === "zombie") {
          m.vy = -360;
          m.onGround = false;
        } else {
          m.vx *= -1;
          m.facing = m.vx >= 0 ? 1 : -1;
        }
      } else {
        m.x = nextX;
      }

      m.vy += GRAVITY * dt;
      m.y += m.vy * dt;
      let mc = Math.max(1, Math.min(cols - 2, Math.floor(m.x / TILE_SIZE)));
      let underR = Math.floor(m.y / TILE_SIZE);

      if (m.vy >= 0 && isSolid(mc, underR)) {
        m.y = underR * TILE_SIZE;
        m.vy = 0;
        m.onGround = true;
      } else {
        m.onGround = false;
      }

      if (getBlock(mc, Math.floor((m.y - 6) / TILE_SIZE)) === BLOCK_LAVA) {
        m.vy = -310;
        m.vx = (m.x < viewportW * 0.5 ? 1 : -1) * 95;
        m.hurtTimer = 0.5;
        spawnParticles(m.x, m.y - 8, "#f57f17", 8, 0.9);
      }

      if (Math.abs(m.vx) > 2 && m.onGround) {
        m.walkPhase += Math.abs(m.vx) * dt * 0.16;
      } else {
        m.walkPhase *= 0.85;
      }
    }
  }

  function findClosestMob(x, y, mobType, maxDist) {
    let best = null;
    let bestD = maxDist;
    for (let i = 0; i < mobs.length; i++) {
      let m = mobs[i];
      if (m.type !== mobType) continue;
      let d = Math.hypot(m.x - x, m.y - y);
      if (d < bestD) {
        bestD = d;
        best = m;
      }
    }
    return best;
  }

  function bonkZombie(rb, zombieMob) {
    let pushDir = zombieMob.x >= rb.x ? 1 : -1;
    zombieMob.vx = pushDir * 210;
    zombieMob.vy = -275;
    zombieMob.hurtTimer = 0.85;
    zombieMob.bubbleText = "Oof!! 💥";
    zombieMob.bubbleTimer = 1.4;
    rb.facing = pushDir;
    rb.eeX = zombieMob.x;
    rb.eeY = zombieMob.y - 20;
    spawnParticles(zombieMob.x, zombieMob.y - 18, "#4aedd9", 14, 1.0);
    rb.alertText = "Guardian: Zombie repelled! 🛡️";
    rb.alertType = "success";
    rb.alertTimer = 2.0;
  }

  function triggerGuardianZombieDefense(rb, zombieMob) {
    rb.defenseCooldown = 8.0;
    rb.eyeMood = "alert";
    rb.alertText = "Guardian: Zombie near PNJ! Intercepting...";
    rb.alertType = "guardian";
    rb.alertTimer = 2.4;
    setPlan(rb, "defend villager PNJ", "defend_village", [
      { type: "intercept_mob", mob: zombieMob },
      { type: "celebrate" },
    ]);
  }

  // ============================================================================
  // PARTICLES & FALLING BLOCKS
  // ============================================================================
  function spawnParticles(wx, wy, color, count, speedScale, glyph) {
    let scale = speedScale === undefined ? 1 : speedScale;
    for (let i = 0; i < count; i++) {
      if (particles.length >= MAX_PARTICLES) particles.shift();
      let angle = -Math.PI * Math.random();
      let speed = (45 + Math.random() * 135) * scale;
      particles.push({
        x: wx + (Math.random() - 0.5) * 14,
        y: wy + (Math.random() - 0.5) * 14,
        vx: glyph ? (Math.random() - 0.5) * 26 : Math.cos(angle) * speed + (Math.random() - 0.5) * 60,
        vy: glyph ? -36 - Math.random() * 24 : Math.sin(angle) * speed - 35,
        size: 4,
        color: color,
        life: glyph ? 1.1 : 0.45 + Math.random() * 0.45,
        maxLife: glyph ? 1.1 : 0.9,
        noGravity: Boolean(glyph),
        glyph: glyph || null,
      });
    }
  }

  function spawnAmbientCaveEmbers(dt) {
    if (lavaCols.length > 0 && Math.random() < dt * 7.5) {
      let lc = lavaCols[Math.floor(Math.random() * lavaCols.length)];
      if (particles.length < MAX_PARTICLES) {
        particles.push({
          x: (lc + Math.random()) * TILE_SIZE,
          y: (rows - 2) * TILE_SIZE + 4,
          vx: (Math.random() - 0.5) * 18,
          vy: -30 - Math.random() * 44,
          size: 4,
          color: Math.random() < 0.5 ? "#ffe054" : "#f57f17",
          life: 0.6 + Math.random() * 0.6,
          maxLife: 1.2,
          noGravity: true,
          glyph: null,
        });
      }
    }
  }

  function spawnFallingBlock(wx, wy, vx, vy, blockType, isSlipped, ownerRobot) {
    if (fallingBlocks.length >= MAX_FALLING_BLOCKS) return;
    fallingBlocks.push({
      x: wx,
      y: wy,
      vx: vx,
      vy: vy,
      angle: 0,
      vAngle: (vx >= 0 ? 1 : -1) * (2.2 + Math.random() * 3.0),
      type: blockType,
      isSlipped: Boolean(isSlipped),
      ownerRobot: ownerRobot || null,
    });
  }

  function updateFallingBlocks(dt) {
    for (let i = fallingBlocks.length - 1; i >= 0; i--) {
      let fb = fallingBlocks[i];
      fb.vy += GRAVITY * dt;
      fb.x += fb.vx * dt;
      fb.y += fb.vy * dt;
      fb.angle += fb.vAngle * dt;

      if (fb.x < TILE_SIZE * 0.5) {
        fb.x = TILE_SIZE * 0.5;
        fb.vx *= -0.45;
      } else if (fb.x > (cols - 0.5) * TILE_SIZE) {
        fb.x = (cols - 0.5) * TILE_SIZE;
        fb.vx *= -0.45;
      }

      let c = Math.max(0, Math.min(cols - 1, Math.floor(fb.x / TILE_SIZE)));
      let bottomRow = Math.floor((fb.y + TILE_SIZE * 0.45) / TILE_SIZE);

      if (bottomRow >= 0 && bottomRow < rows && getBlock(c, bottomRow) === BLOCK_LAVA) {
        if (fb.isSlipped) {
          fb.vy = -250;
          fb.vx = -70;
          continue;
        }
        spawnParticles(fb.x, fb.y, "#f57f17", 14, 1.0);
        fallingBlocks.splice(i, 1);
        continue;
      }

      if (bottomRow >= rows - 1 || (bottomRow >= 0 && isSolid(c, bottomRow))) {
        let settleR = Math.min(rows - 2, bottomRow - 1);
        while (settleR > 1 && isSolid(c, settleR)) {
          settleR--;
        }
        if (inBounds(c, settleR)) {
          setBlock(c, settleR, fb.type);
          decorGrid[idx(c, settleR)] = DECOR_NONE;
          let meta = BLOCK_META[fb.type];
          spawnParticles(
            (c + 0.5) * TILE_SIZE,
            (settleR + 0.8) * TILE_SIZE,
            meta ? meta.particle : "#866043",
            6,
            0.7
          );
          if (fb.isSlipped && fb.ownerRobot) {
            scheduleSlipRecovery(fb.ownerRobot, c, settleR, fb.type);
          }
        }
        fallingBlocks.splice(i, 1);
      }
    }
  }

  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      let p = particles[i];
      if (!p.noGravity) p.vy += GRAVITY * 0.55 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
  }

  // ============================================================================
  // DIFFUSION ROLLOUT PREVIEW & MULTI-ROBOT TASK PLANNER
  // ============================================================================
  function triggerRolloutPreview(rb, targetX, targetY) {
    rb.rollouts = [];
    let startX = rb.eeX || rb.x;
    let startY = rb.eeY || rb.y - 20;
    for (let i = 0; i < ROLLOUT_COUNT; i++) {
      let isSelected = i === 0;
      let spreadX = isSelected ? 0 : (Math.random() - 0.5) * 44;
      let spreadY = isSelected ? 0 : (Math.random() - 0.5) * 32;
      let arcLift = 28 + i * 16 + Math.random() * 14;
      rb.rollouts.push({
        x0: startX,
        y0: startY,
        cx: (startX + targetX) * 0.5 + spreadX * 0.6,
        cy: Math.min(startY, targetY) - arcLift,
        x1: targetX + spreadX,
        y1: targetY + spreadY,
        selected: isSelected,
      });
    }
    rb.rolloutTimer = 0.85;
  }

  function findNearestBlockForRobot(rb, predicate) {
    let rc = Math.floor(rb.x / TILE_SIZE);
    let rr = Math.floor(rb.y / TILE_SIZE);
    let best = null;
    let bestScore = Infinity;
    for (let c = 1; c < cols - 1; c++) {
      for (let r = 2; r < rows - 1; r++) {
        let b = getBlock(c, r);
        if (!predicate(b, c, r)) continue;
        let reachable = !isSolid(c, r - 1) || !isSolid(c - 1, r) || !isSolid(c + 1, r);
        if (!reachable) continue;
        let dist = Math.abs(c - rc) + Math.abs(r - rr) * 0.6;
        if (dist < bestScore) {
          bestScore = dist;
          best = { c: c, r: r, type: b };
        }
      }
    }
    return best;
  }

  function getPedestalStackTopRow(col) {
    let padR = -1;
    for (let r = rows - 1; r >= 2; r--) {
      if (getBlock(col, r) === BLOCK_CHISELED_STONE) {
        padR = r;
        break;
      }
    }
    if (padR === -1) padR = surfaceRowAt(col);
    let topR = padR - 1;
    while (topR > 3 && getBlock(col, topR) !== BLOCK_AIR) {
      topR--;
    }
    return topR;
  }

  function clearTallTowerIfNeeded() {
    let count = 0;
    let surfR = rows - surfaceHeights[padCol];
    for (let r = 2; r < surfR; r++) {
      if (STACKABLE_MC_BLOCKS.includes(getBlock(padCol, r))) count++;
    }
    if (count >= 3) {
      for (let r = 2; r < surfR; r++) {
        let b = getBlock(padCol, r);
        if (STACKABLE_MC_BLOCKS.includes(b)) {
          setBlock(padCol, r, BLOCK_AIR);
          let newCol = Math.max(2, Math.min(cols - 3, shaftCol + 7 + (count % 5)));
          let sr = surfaceRowAt(newCol);
          if (sr > 3 && getBlock(newCol, sr - 1) === BLOCK_AIR) {
            setBlock(newCol, sr - 1, b);
          }
          count--;
          if (count <= 1) break;
        }
      }
    }
  }

  function setPlan(rb, prompt, taskName, steps) {
    rb.promptText = rb.name + ': "' + prompt + '"';
    rb.taskName = taskName;
    rb.planQueue = steps;
    rb.stepIndex = 0;
    rb.totalSteps = Math.max(1, steps.length);
    rb.progress = 0.04;
    rb.targetProgress = 0.08;
    rb.eyeMood = "focus";
    rb.actionTimer = 0;
  }

  function buildWaypointsBetweenLayers(rb, targetCol, targetIsCave) {
    let rc = Math.max(0, Math.min(cols - 1, Math.floor(rb.x / TILE_SIZE)));
    let robotInCave = rb.y > (rows - surfaceHeights[rc] + 1.5) * TILE_SIZE;
    let steps = [];
    let caveBottomCol = Math.min(cols - 4, shaftCol + 5);

    if (!robotInCave && targetIsCave) {
      steps.push({ type: "move_exact", c: shaftCol, layer: "surface" });
      steps.push({ type: "move_exact", c: caveBottomCol, layer: "cave" });
    } else if (robotInCave && !targetIsCave) {
      steps.push({ type: "move_exact", c: caveBottomCol, layer: "cave" });
      steps.push({ type: "move_exact", c: shaftCol - 1, layer: "surface" });
    }
    steps.push({ type: "move_near", c: targetCol, layer: targetIsCave ? "cave" : "surface" });
    return steps;
  }

  function planTaskForRobot(rb, kind) {
    clearTallTowerIfNeeded();

    // 1. ROBOT DANCE CHOREOGRAPHY!
    if (kind === "dance") {
      setPlan(rb, "dance choreography", "dance", [
        { type: "dance_routine", duration: 4.8, totalDuration: 4.8 },
        { type: "celebrate" },
      ]);
      return;
    }

    // 2. TRIGGER SLIP (GUARDIAN DEMO)
    if (kind === "trigger_slip") {
      rb.forceNextSlip = true;
      planTaskForRobot(rb, "stack_tower");
      rb.promptText = rb.name + ': "stack block (slip test)"';
      return;
    }

    // 3. MINE DIAMOND IN CAVE & TRADE WITH PNJ
    if (kind === "mine_diamond_trade") {
      let diamond = findNearestBlockForRobot(rb, function (b, c, r) {
        return (
          (b === BLOCK_DIAMOND_ORE || b === BLOCK_EMERALD_ORE) &&
          r > rows - surfaceHeights[c] + 1 &&
          !lavaCols.includes(c)
        );
      });
      if (!diamond) {
        let dc = Math.min(cols - 5, shaftCol + 6 + (rb.id === "reki" ? 2 : 0));
        if (!lavaCols.includes(dc) && inBounds(dc, caveFloorRow - 1)) {
          setBlock(dc, caveFloorRow - 1, BLOCK_DIAMOND_ORE);
          diamond = { c: dc, r: caveFloorRow - 1, type: BLOCK_DIAMOND_ORE };
        }
      }
      if (diamond) {
        let villager = findClosestMob(rb.x, rb.y, "villager", 9999);
        let vCol = villager ? Math.floor(villager.x / TILE_SIZE) : villagerPostCol;
        let steps = []
          .concat(buildWaypointsBetweenLayers(rb, diamond.c, true))
          .concat([
            { type: "mine", c: diamond.c, r: diamond.r, holdResult: BLOCK_DIAMOND_ORE },
            { type: "move_exact", c: Math.min(cols - 4, shaftCol + 5), layer: "cave" },
            { type: "move_exact", c: shaftCol - 1, layer: "surface" },
            { type: "move_near", c: vCol, layer: "surface" },
            { type: "trade_villager" },
            { type: "celebrate" },
          ]);
        setPlan(rb, "mine diamond & trade PNJ", "mine_diamond_trade", steps);
        return;
      }
    }

    // 4. EXPLORE LAVA CAVE
    if (kind === "explore_cave") {
      let offset = rb.id === "reki" ? 3 : 0;
      let targetCaveCol = Math.min(cols - 5, Math.max(shaftCol + 6, Math.floor(cols * 0.52) + offset));
      let steps = []
        .concat(buildWaypointsBetweenLayers(rb, targetCaveCol, true))
        .concat([
          { type: "pause", duration: 0.8 },
          { type: "move_exact", c: Math.min(cols - 4, shaftCol + 5), layer: "cave" },
          { type: "move_exact", c: shaftCol - 1, layer: "surface" },
          { type: "celebrate" },
        ]);
      setPlan(rb, "explore lava & diamond cave", "explore_cave", steps);
      return;
    }

    // 5. HUNT & REPEL ZOMBIES
    if (kind === "defend_village") {
      let z = findClosestMob(rb.x, rb.y, "zombie", 9999);
      if (!z) {
        triggerWorldEvent("spawn_zombie");
        z = findClosestMob(rb.x, rb.y, "zombie", 9999);
      }
      if (z) {
        let zc = Math.max(0, Math.min(cols - 1, Math.floor(z.x / TILE_SIZE)));
        let zInCave = z.y > (rows - surfaceHeights[zc] + 1.5) * TILE_SIZE;
        let steps = []
          .concat(buildWaypointsBetweenLayers(rb, zc, zInCave))
          .concat([
            { type: "intercept_mob", mob: z },
            { type: "celebrate" },
          ]);
        setPlan(rb, "hunt & repel zombie", "defend_village", steps);
        return;
      }
    }

    // 6. STACK MINECRAFT BLOCKS ON STONE ALTAR
    if (kind === "stack_tower") {
      let blockSpot = findNearestBlockForRobot(rb, function (b, c, r) {
        return (
          STACKABLE_MC_BLOCKS.includes(b) &&
          Math.abs(c - padCol) > 1 &&
          r <= rows - surfaceHeights[c]
        );
      });
      if (!blockSpot) {
        scatterMinecraftBlocks(3);
        blockSpot = findNearestBlockForRobot(rb, function (b, c) {
          return STACKABLE_MC_BLOCKS.includes(b) && Math.abs(c - padCol) > 1;
        });
      }
      if (blockSpot) {
        let placeR = getPedestalStackTopRow(padCol);
        let steps = []
          .concat(buildWaypointsBetweenLayers(rb, blockSpot.c, false))
          .concat([
            { type: "pickup", c: blockSpot.c, r: blockSpot.r },
            { type: "move_near", c: padCol, layer: "surface" },
            { type: "place", c: padCol, r: placeR, allowSlip: true },
            { type: "celebrate" },
          ]);
        setPlan(rb, "stack blocks on altar", "stack_tower", steps);
        return;
      }
    }

    // 7. BUILD OAK SHELTER ARCH
    if (kind === "build_arch") {
      let baseCol = Math.min(cols - 6, Math.max(shaftCol + 7, Math.floor(cols * 0.7)));
      let sr = surfaceRowAt(baseCol);
      if (sr > 6) {
        for (let dc = 0; dc <= 2; dc++) {
          for (let dr = 1; dr <= 3; dr++) {
            if (getBlock(baseCol + dc, sr - dr) === BLOCK_OAK_PLANKS) {
              setBlock(baseCol + dc, sr - dr, BLOCK_AIR);
            }
          }
        }
        let steps = []
          .concat(buildWaypointsBetweenLayers(rb, baseCol, false))
          .concat([
            { type: "place_direct", c: baseCol, r: sr - 1, blockType: BLOCK_OAK_PLANKS },
            { type: "place_direct", c: baseCol, r: sr - 2, blockType: BLOCK_OAK_PLANKS },
            { type: "move_near", c: baseCol + 2, layer: "surface" },
            { type: "place_direct", c: baseCol + 2, r: sr - 1, blockType: BLOCK_OAK_PLANKS },
            { type: "place_direct", c: baseCol + 2, r: sr - 2, blockType: BLOCK_OAK_PLANKS },
            { type: "place_direct", c: baseCol + 1, r: sr - 2, blockType: BLOCK_OAK_PLANKS },
            { type: "celebrate" },
          ]);
        setPlan(rb, "build oak shelter arch", "build_arch", steps);
        return;
      }
    }

    setPlan(rb, "patrol village", "patrol", [
      { type: "move_near", c: padCol + 2 },
      { type: "celebrate" },
    ]);
  }

  function scheduleNextAutonomousTask(rb) {
    let rot = HI3R_TASK_ROTATION;
    if (rb.id === "reki") rot = REKI_TASK_ROTATION;
    else if (rb.id === "pointact") rot = POINTACT_TASK_ROTATION;
    else if (rb.id === "sawam") rot = SAWAM_TASK_ROTATION;
    let kind = rot[rb.rotationIdx % rot.length];
    rb.rotationIdx++;
    planTaskForRobot(rb, kind);
  }

  function dispatchPredefinedTaskToSelectedRobots(taskKind) {
    for (let i = 0; i < robots.length; i++) {
      if (targetRobotSelection === "both" || robots[i].id === targetRobotSelection) {
        planTaskForRobot(robots[i], taskKind);
      }
    }
  }

  function scheduleSlipRecovery(rb, slippedCol, slippedRow, blockType) {
    rb.eyeMood = "alert";
    rb.alertText = "Guardian: slip detected! Replanning...";
    rb.alertType = "guardian";
    rb.alertTimer = 2.8;
    rb.progress = Math.max(0.12, rb.progress - 0.35);
    rb.targetProgress = rb.progress;

    let slippedInCave = slippedRow > rows - surfaceHeights[slippedCol] + 1;
    let placeR = getPedestalStackTopRow(padCol);
    rb.promptText = rb.name + ': "recover slipped block"';

    let steps = [{ type: "pause", duration: 0.4 }]
      .concat(buildWaypointsBetweenLayers(rb, slippedCol, slippedInCave))
      .concat([{ type: "pickup", c: slippedCol, r: slippedRow, expectedType: blockType }]);

    if (slippedInCave) {
      steps.push({ type: "move_exact", c: Math.min(cols - 4, shaftCol + 5), layer: "cave" });
      steps.push({ type: "move_exact", c: shaftCol - 1, layer: "surface" });
    }
    steps.push({ type: "move_near", c: padCol, layer: "surface" });
    steps.push({ type: "place", c: padCol, r: placeR, allowSlip: false });
    steps.push({ type: "celebrate" });

    rb.planQueue = steps;
    rb.stepIndex = 0;
    rb.totalSteps = steps.length;
    rb.actionTimer = 0;
  }

  // ============================================================================
  // ROBOT STEP EXECUTION & PHYSICS
  // ============================================================================
  function executeRobotPlan(rb, dt) {
    if (rb.defenseCooldown > 0) rb.defenseCooldown -= dt;

    // Spontaneous cursor handover easter egg
    if (
      pointer.inside &&
      pointer.stillTimer > CURSOR_HANDOVER_TIME &&
      rb.taskName !== "dance" &&
      rb.alertType !== "guardian"
    ) {
      let dx = pointer.x - rb.x;
      let dy = pointer.y - (rb.y - 24);
      if (Math.hypot(dx, dy) < 110) {
        pointer.stillTimer = -3.0;
        rb.facing = dx >= 0 ? 1 : -1;
        rb.alertText = "Handover ready 🤝 (click world)";
        rb.alertType = "handover";
        rb.alertTimer = 2.2;
        rb.eyeMood = "happy";
        rb.eeTargetX = rb.x + rb.facing * 26;
        rb.eeTargetY = rb.y - 38;
      }
    }

    if (rb.planQueue.length === 0 || rb.stepIndex >= rb.planQueue.length) {
      rb.vx *= 0.8;
      rb.idleCooldown -= dt;
      if (rb.idleCooldown <= 0) {
        rb.idleCooldown = 1.0;
        scheduleNextAutonomousTask(rb);
      }
      return;
    }

    let step = rb.planQueue[rb.stepIndex];
    rb.targetProgress = Math.min(1, (rb.stepIndex + 0.35) / rb.totalSteps);

    if (step.type === "pause") {
      rb.vx = 0;
      step.duration -= dt;
      if (step.duration <= 0) advanceStep(rb);
      return;
    }

    // SYNCHRONIZED ROBOT DANCE CHOREOGRAPHY!
    if (step.type === "dance_routine") {
      step.duration -= dt;
      let elapsed = step.totalDuration - step.duration;
      rb.targetProgress = Math.min(0.98, elapsed / step.totalDuration);
      rb.eyeMood = "happy";
      rb.alertText = "💃 Dancing to the beat!";
      rb.alertType = "success";
      rb.alertTimer = 0.25;

      // Rhythmic side-to-side groove + beat hops + overhead figure-8 arm wave!
      let beat = elapsed * 6.5 + (rb.id === "reki" ? Math.PI * 0.5 : 0);
      rb.vx = Math.sin(beat) * 78;
      rb.facing = Math.cos(beat * 0.5) >= 0 ? 1 : -1;

      if (rb.onGround && Math.sin(beat * 2) > 0.92) {
        rb.vy = -255;
        rb.onGround = false;
        rb.squash = -0.2;
      }

      rb.eeTargetX = rb.x + Math.sin(beat * 1.5) * 26;
      rb.eeTargetY = rb.y - 44 + Math.cos(beat * 3) * 10;
      rb.gripperOpen = 0.5 + 0.45 * Math.sin(beat * 4);

      if (Math.random() < dt * 7) {
        let noteColors = ["#38bdf8", "#4ade80", "#facc15", "#f472b6"];
        let noteCol = noteColors[Math.floor(Math.random() * noteColors.length)];
        spawnParticles(
          rb.x + (Math.random() - 0.5) * 24,
          rb.y - 44,
          noteCol,
          1,
          0.6,
          Math.random() < 0.5 ? "♪" : "♫"
        );
      }

      if (step.duration <= 0) {
        rb.vx = 0;
        advanceStep(rb);
      }
      return;
    }

    if (step.type === "intercept_mob") {
      let mob = step.mob;
      if (!mob || !mobs.includes(mob)) {
        advanceStep(rb);
        return;
      }
      let dist = mob.x - rb.x;
      let dist2D = Math.hypot(dist, mob.y - rb.y);
      rb.facing = dist >= 0 ? 1 : -1;
      if (dist2D <= 46) {
        rb.vx = 0;
        bonkZombie(rb, mob);
        advanceStep(rb);
        return;
      }
      rb.vx = rb.facing * (ROBOT_SPEED * 1.15);
      step.timeout = (step.timeout || 4.0) - dt;
      if (step.timeout <= 0) {
        bonkZombie(rb, mob);
        advanceStep(rb);
      }
      return;
    }

    if (step.type === "trade_villager") {
      rb.vx = 0;
      let v = findClosestMob(rb.x, rb.y, "villager", 9999);
      if (v) {
        rb.facing = v.x >= rb.x ? 1 : -1;
        rb.eeTargetX = v.x;
        rb.eeTargetY = v.y - 26;
      }
      rb.actionTimer += dt;
      if (rb.actionTimer >= 0.55) {
        rb.heldBlock = BLOCK_AIR;
        if (v) {
          v.emeralds++;
          v.vy = -220;
          v.onGround = false;
          v.bubbleText = "Hrmm!! +1 Emerald 💚";
          v.bubbleTimer = 3.0;
          spawnParticles(v.x, v.y - 34, "#17dd62", 14, 0.9);
        }
        rb.alertText = "Traded 1 💎 with PNJ → +1 Emerald!";
        rb.alertType = "success";
        rb.alertTimer = 2.2;
        advanceStep(rb);
      }
      return;
    }

    if (step.type === "move_near" || step.type === "move_exact") {
      let goalX = (step.c + 0.5) * TILE_SIZE;
      let dist = goalX - rb.x;
      let tolerance = step.type === "move_near" ? TILE_SIZE * 1.45 : TILE_SIZE * 0.5;

      if (Math.abs(dist) <= tolerance && rb.onGround) {
        rb.vx = 0;
        if (Math.abs(dist) > 2) rb.facing = dist >= 0 ? 1 : -1;
        advanceStep(rb);
        return;
      }

      let dir = dist >= 0 ? 1 : -1;
      rb.facing = dir;
      rb.vx = dir * ROBOT_SPEED;

      let aheadCol = Math.floor((rb.x + dir * (TILE_SIZE * 0.6)) / TILE_SIZE);
      let footRow = Math.floor((rb.y - 4) / TILE_SIZE);

      if (rb.onGround) {
        let wallHeight = countWallHeight(aheadCol, footRow);
        let isLavaAhead =
          getBlock(aheadCol, footRow) === BLOCK_LAVA ||
          getBlock(aheadCol, footRow + 1) === BLOCK_LAVA ||
          (!isSolid(aheadCol, footRow + 1) && getBlock(aheadCol, footRow + 2) === BLOCK_LAVA);

        if ((wallHeight >= 1 && wallHeight <= MAX_JUMP_UP_TILES) || isLavaAhead) {
          rb.vy = JUMP_VELOCITY * (isLavaAhead ? 1.06 : 1);
          rb.onGround = false;
          rb.squash = -0.18;
        }
      }

      if (Math.abs(rb.x - rb.lastX) < 6 * dt) {
        rb.stuckTimer += dt;
        if (rb.stuckTimer > 0.95) {
          rb.stuckTimer = 0;
          if (rb.onGround) {
            rb.vy = JUMP_VELOCITY * 1.08;
            rb.onGround = false;
          } else {
            let destRow =
              step.layer === "cave"
                ? caveGroundRowAt(step.c, rows - 5)
                : surfaceRowAt(step.c);
            rb.x = (step.c + 0.5) * TILE_SIZE;
            rb.y = destRow * TILE_SIZE;
            rb.vy = 0;
            advanceStep(rb);
          }
        }
      } else {
        rb.stuckTimer = 0;
      }
      rb.lastX = rb.x;
      return;
    }

    if (step.type === "pickup" || step.type === "mine") {
      rb.vx = 0;
      let tx = (step.c + 0.5) * TILE_SIZE;
      let ty = (step.r + 0.5) * TILE_SIZE;
      rb.facing = tx >= rb.x ? 1 : -1;

      if (rb.actionTimer === 0) {
        triggerRolloutPreview(rb, tx, ty);
      }
      rb.actionTimer += dt;
      rb.eeTargetX = tx;
      rb.eeTargetY = ty;
      rb.gripperOpen = rb.actionTimer < 0.28 ? 0.9 : 0.15;

      if (step.type === "mine" && Math.random() < 0.45) {
        let b = getBlock(step.c, step.r);
        let meta = BLOCK_META[b];
        spawnParticles(tx, ty, meta ? meta.particle : "#4aedd9", 2, 0.6);
      }

      let needed = step.type === "mine" ? 0.65 : 0.42;
      if (rb.actionTimer >= needed) {
        let actual = getBlock(step.c, step.r);
        if (actual !== BLOCK_AIR && actual !== BLOCK_CHISELED_STONE) {
          let meta = BLOCK_META[actual];
          spawnParticles(tx, ty, meta ? meta.particle : "#4aedd9", step.type === "mine" ? 14 : 7, 0.9);
          setBlock(step.c, step.r, BLOCK_AIR);
          rb.heldBlock =
            step.holdResult ||
            (step.type === "mine"
              ? BLOCK_DIAMOND_ORE
              : STACKABLE_MC_BLOCKS.includes(actual)
              ? actual
              : step.expectedType || BLOCK_TNT);
        } else {
          rb.heldBlock = step.holdResult || step.expectedType || BLOCK_TNT;
        }
        advanceStep(rb);
      }
      return;
    }

    if (step.type === "place" || step.type === "place_direct") {
      rb.vx = 0;
      let targetRow = step.type === "place" ? getPedestalStackTopRow(step.c) : step.r;
      let tx = (step.c + 0.5) * TILE_SIZE;
      let ty = (targetRow + 0.5) * TILE_SIZE;
      rb.facing = tx >= rb.x ? 1 : -1;

      if (rb.actionTimer === 0) {
        triggerRolloutPreview(rb, tx, ty);
      }
      rb.actionTimer += dt;
      rb.eeTargetX = tx;
      rb.eeTargetY = ty;

      if (rb.actionTimer >= 0.44) {
        let blockToPlace =
          step.blockType ||
          step.blockOverride ||
          (rb.heldBlock !== BLOCK_AIR ? rb.heldBlock : BLOCK_BOOKSHELF);

        rb.heldBlock = BLOCK_AIR;
        rb.gripperOpen = 0.85;

        let shouldSlip =
          rb.forceNextSlip ||
          (step.allowSlip && Math.random() < SLIP_PROBABILITY);
        rb.forceNextSlip = false;

        if (shouldSlip) {
          spawnFallingBlock(
            tx,
            ty - 8,
            85 + Math.random() * 45,
            -175,
            blockToPlace,
            true,
            rb
          );
          rb.eyeMood = "alert";
          rb.alertText = "Slip! Gripper lost grasp...";
          rb.alertType = "guardian";
          rb.alertTimer = 1.6;
          rb.planQueue = [{ type: "pause", duration: 1.5 }];
          rb.stepIndex = 0;
          rb.actionTimer = 0;
          return;
        }

        if (inBounds(step.c, targetRow)) {
          setBlock(step.c, targetRow, blockToPlace);
          let meta = BLOCK_META[blockToPlace];
          spawnParticles(tx, ty, meta ? meta.particle : "#a2824e", 8, 0.7);
        }
        advanceStep(rb);
      }
      return;
    }

    if (step.type === "celebrate") {
      rb.vx = 0;
      rb.progress = 1;
      rb.targetProgress = 1;
      rb.eyeMood = "happy";
      if (rb.alertTimer <= 0.3) {
        rb.alertText = "Episode #" + rb.episodeCount + " complete (+1.0 reward)";
        rb.alertType = "success";
        rb.alertTimer = 1.8;
      }
      if (rb.onGround) {
        rb.vy = -220;
        rb.onGround = false;
      }
      spawnParticles(rb.x, rb.y - 34, "#4aedd9", 8, 0.8);
      rb.episodeCount++;
      rb.planQueue = [];
      rb.stepIndex = 0;
      rb.idleCooldown = 1.1;
    }
  }

  function countWallHeight(col, footRow) {
    if (!isSolid(col, footRow)) return 0;
    let h = 0;
    while (h <= MAX_JUMP_UP_TILES + 1 && isSolid(col, footRow - h)) {
      h++;
    }
    return h;
  }

  function advanceStep(rb) {
    rb.stepIndex++;
    rb.actionTimer = 0;
    rb.gripperOpen = 0.25;
    rb.targetProgress = Math.min(1, rb.stepIndex / Math.max(1, rb.totalSteps));
  }

  function updateSingleRobotPhysics(rb, dt) {
    let nextX = rb.x + rb.vx * dt;
    let halfW = 11;
    let dir = rb.vx >= 0 ? 1 : -1;
    let leadCol = Math.floor((nextX + dir * halfW) / TILE_SIZE);
    let footRow = Math.floor((rb.y - 3) / TILE_SIZE);
    let headRow = Math.floor((rb.y - 26) / TILE_SIZE);

    if (leadCol < 1 || leadCol >= cols - 1) {
      rb.vx = 0;
    } else if (isSolid(leadCol, footRow)) {
      if (
        rb.onGround &&
        !isSolid(leadCol, footRow - 1) &&
        !isSolid(leadCol, footRow - 2) &&
        MAX_STEP_UP_TILES >= 1
      ) {
        rb.x = nextX;
        rb.y = footRow * TILE_SIZE;
      } else {
        rb.vx = 0;
      }
    } else if (isSolid(leadCol, headRow)) {
      rb.vx = 0;
    } else {
      rb.x = nextX;
    }

    rb.vy += GRAVITY * dt;
    rb.y += rb.vy * dt;

    let centerCol = Math.max(0, Math.min(cols - 1, Math.floor(rb.x / TILE_SIZE)));
    let underRow = Math.floor(rb.y / TILE_SIZE);

    if (rb.vy >= 0 && isSolid(centerCol, underRow)) {
      if (!rb.onGround && rb.vy > 180) {
        rb.squash = 0.22;
      }
      rb.y = underRow * TILE_SIZE;
      rb.vy = 0;
      rb.onGround = true;
    } else {
      rb.onGround = false;
    }

    if (getBlock(centerCol, Math.floor((rb.y - 6) / TILE_SIZE)) === BLOCK_LAVA) {
      rb.vy = JUMP_VELOCITY * 0.95;
      rb.onGround = false;
      spawnParticles(rb.x, rb.y - 6, "#f57f17", 8, 0.9);
    }

    if (rb.y > (rows - 1) * TILE_SIZE) {
      rb.y = (rows - 1) * TILE_SIZE;
      rb.vy = 0;
      rb.onGround = true;
    }

    rb.wheelPhase += rb.vx * dt * 0.16;
    rb.squash += (0 - rb.squash) * Math.min(1, dt * 12);

    let activeStep = rb.planQueue[rb.stepIndex];
    let isCustomArmPose =
      activeStep &&
      (activeStep.type === "pickup" ||
        activeStep.type === "mine" ||
        activeStep.type === "place" ||
        activeStep.type === "place_direct" ||
        activeStep.type === "trade_villager" ||
        activeStep.type === "dance_routine");

    if (!isCustomArmPose && rb.alertType !== "handover") {
      if (rb.modelType === "ur5" || rb.modelType === "franka") {
        rb.eeTargetX = rb.x + rb.facing * 18;
        rb.eeTargetY = rb.y - (rb.heldBlock !== BLOCK_AIR ? 36 : 29);
      } else if (rb.modelType === "g1") {
        let armSwing = Math.sin(rb.wheelPhase * 0.8) * 6;
        rb.eeTargetX = rb.x + rb.facing * 13 + (rb.heldBlock === BLOCK_AIR ? armSwing : 0);
        rb.eeTargetY = rb.y - (rb.heldBlock !== BLOCK_AIR ? 34 : 24);
      } else {
        rb.eeTargetX = rb.x + rb.facing * 16;
        rb.eeTargetY = rb.y - (rb.heldBlock !== BLOCK_AIR ? 32 : 22);
      }
    }

    if (rb.modelType === "ur5" || rb.modelType === "franka") {
      rb.shoulderX = rb.x;
      rb.shoulderY = rb.y - 17;
    } else if (rb.modelType === "g1") {
      rb.shoulderX = rb.x + rb.facing * 2;
      rb.shoulderY = rb.y - 33;
    } else {
      rb.shoulderX = rb.x + rb.facing * 2;
      rb.shoulderY = rb.y - 20;
    }

    let lerpRate = Math.min(1, dt * 13);
    rb.eeX += (rb.eeTargetX - rb.eeX) * lerpRate;
    rb.eeY += (rb.eeTargetY - rb.eeY) * lerpRate;

    rb.blinkTimer -= dt;
    if (rb.blinkTimer <= 0) {
      rb.blinkDuration = 0.13;
      rb.blinkTimer = 2.4 + Math.random() * 3.2;
    }
    if (rb.blinkDuration > 0) rb.blinkDuration -= dt;

    if (rb.alertTimer > 0) {
      rb.alertTimer -= dt;
      if (rb.alertTimer <= 0) {
        rb.alertType = "none";
        rb.alertText = "";
        rb.eyeMood = "focus";
      }
    }

    rb.progress += (rb.targetProgress - rb.progress) * Math.min(1, dt * 6);
    if (rb.rolloutTimer > 0) rb.rolloutTimer -= dt;
  }

  // ============================================================================
  // 2-LINK ANALYTICAL INVERSE KINEMATICS
  // ============================================================================
  function solveArmIK(sx, sy, tx, ty, facing, l1, l2) {
    let dx = tx - sx;
    let dy = ty - sy;
    let maxReach = l1 + l2 - 0.5;
    let rawDist = Math.hypot(dx, dy) || 1;
    let dist = Math.min(maxReach, Math.max(4, rawDist));
    let clampedX = sx + (dx / rawDist) * dist;
    let clampedY = sy + (dy / rawDist) * dist;

    let cosElbow = Math.max(
      -1,
      Math.min(1, (dist * dist - l1 * l1 - l2 * l2) / (2 * l1 * l2))
    );
    let elbowSign = facing >= 0 ? -1 : 1;
    let q2 = elbowSign * Math.acos(cosElbow);
    let baseAngle = Math.atan2(clampedY - sy, clampedX - sx);
    let q1 = baseAngle - Math.atan2(l2 * Math.sin(q2), l1 + l2 * Math.cos(q2));

    return {
      elbowX: sx + Math.cos(q1) * l1,
      elbowY: sy + Math.sin(q1) * l1,
      endX: clampedX,
      endY: clampedY,
      endAngle: q1 + q2,
    };
  }

  // ============================================================================
  // RENDERING: DAY/NIGHT SKY, STARS, MOON, CAVES, BLOCKS, MOBS & BOTH ROBOTS
  // ============================================================================
  function lerpHexColor(c1, c2, t) {
    let r1 = parseInt(c1.slice(1, 3), 16);
    let g1 = parseInt(c1.slice(3, 5), 16);
    let b1 = parseInt(c1.slice(5, 7), 16);
    let r2 = parseInt(c2.slice(1, 3), 16);
    let g2 = parseInt(c2.slice(3, 5), 16);
    let b2 = parseInt(c2.slice(5, 7), 16);
    let r = Math.round(r1 + (r2 - r1) * t);
    let g = Math.round(g1 + (g2 - g1) * t);
    let b = Math.round(b1 + (b2 - b1) * t);
    return "rgb(" + r + "," + g + "," + b + ")";
  }

  function drawSkyAndClouds() {
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, viewportW, viewportH);

    // Day <-> Night Sky Gradient (plus storm darkening when raining)
    let rainDim = isRaining ? 0.22 : 0;
    let tNight = Math.min(1, nightBlend + rainDim * 0.5);
    let topDay = isPlayground ? "#cfe4ff" : "#eef6ff";
    let midDay = isPlayground ? "#e8f2ff" : "#fafdff";
    let botDay = "#dbeafe";

    let skyGrad = ctx.createLinearGradient(0, 0, 0, viewportH);
    skyGrad.addColorStop(0, lerpHexColor(topDay, "#090f1f", tNight));
    skyGrad.addColorStop(0.58, lerpHexColor(midDay, "#131e38", tNight));
    skyGrad.addColorStop(1, lerpHexColor(botDay, "#1e293b", tNight));
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, viewportW, viewportH);

    // Twinkling Pixel Stars & Blocky Minecraft Moon at Night!
    if (nightBlend > 0.08) {
      ctx.save();
      for (let i = 0; i < stars.length; i++) {
        let st = stars[i];
        let twinkle = 0.45 + 0.55 * Math.sin(simTime * 2.6 + st.phase);
        ctx.globalAlpha = nightBlend * twinkle;
        ctx.fillStyle = "#f8fafc";
        ctx.fillRect(st.x, st.y, st.size, st.size);
      }
      // Blocky 28x28 Pixel Minecraft Moon in upper-right sky
      ctx.globalAlpha = nightBlend * 0.95;
      let moonX = Math.round(viewportW * 0.84);
      let moonY = 74;
      ctx.fillStyle = "#fef9c3";
      ctx.fillRect(moonX, moonY, 28, 28);
      ctx.fillStyle = "#fde047";
      ctx.fillRect(moonX + 4, moonY + 4, 8, 8);
      ctx.fillStyle = "#e2e8f0";
      ctx.fillRect(moonX + 14, moonY + 14, 10, 10);
      ctx.restore();
    }

    // Blocky Minecraft Clouds (storm-grey during rain, indigo-tinted at night)
    for (let i = 0; i < clouds.length; i++) {
      let cl = clouds[i];
      if (isRaining) {
        ctx.fillStyle = "rgba(100, 116, 139, 0.72)";
      } else if (nightBlend > 0.4) {
        ctx.fillStyle = "rgba(51, 65, 85, 0.55)";
      } else {
        ctx.fillStyle = isPlayground ? "rgba(255, 255, 255, 0.88)" : "rgba(226, 238, 255, 0.68)";
      }
      let baseX = Math.floor(cl.x / PIXEL_SCALE) * PIXEL_SCALE;
      let baseY = Math.floor(cl.y / PIXEL_SCALE) * PIXEL_SCALE;
      ctx.fillRect(baseX, baseY, cl.blocks * TILE_SIZE, 14);
      ctx.fillStyle = isRaining ? "rgba(51, 65, 85, 0.55)" : "rgba(148, 163, 184, 0.28)";
      ctx.fillRect(baseX, baseY + 12, cl.blocks * TILE_SIZE, 4);
    }
  }

  function drawCaveWallsAndGlow() {
    // Cave & Villager House Backwalls
    for (let r = 0; r < rows; r++) {
      let py = r * TILE_SIZE;
      for (let c = 0; c < cols; c++) {
        let bg = bgGrid[idx(c, r)];
        if (bg === BG_NONE || isSolid(c, r)) continue;
        let tex = bgTextures[bg];
        if (tex) {
          ctx.drawImage(tex, c * TILE_SIZE, py, TILE_SIZE, TILE_SIZE);
        }
      }
    }

    // Warm Torchlight & Molten Lava Glow (brighter at night!)
    let glowBoost = 1 + nightBlend * 0.45;
    ctx.save();
    for (let r = 2; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        let b = grid[idx(c, r)];
        if (b === BLOCK_LAVA) {
          let gx = (c + 0.5) * TILE_SIZE;
          let gy = (r + 0.3) * TILE_SIZE;
          let pulse = (62 + Math.sin(simTime * 3.2 + c) * 6) * glowBoost;
          let grad = ctx.createRadialGradient(gx, gy, 4, gx, gy, pulse);
          grad.addColorStop(0, "rgba(252, 180, 38, 0.38)");
          grad.addColorStop(1, "rgba(245, 127, 23, 0)");
          ctx.fillStyle = grad;
          ctx.fillRect(gx - pulse, gy - pulse, pulse * 2, pulse * 2);
        } else if (b === BLOCK_TORCH) {
          let gx = (c + 0.5) * TILE_SIZE;
          let gy = (r + 0.35) * TILE_SIZE;
          let pulse = (52 + Math.sin(simTime * 7 + c * 2) * 4) * glowBoost;
          let grad = ctx.createRadialGradient(gx, gy, 2, gx, gy, pulse);
          grad.addColorStop(0, "rgba(255, 216, 61, 0.32)");
          grad.addColorStop(1, "rgba(255, 216, 61, 0)");
          ctx.fillStyle = grad;
          ctx.fillRect(gx - pulse, gy - pulse, pulse * 2, pulse * 2);
        }
      }
    }
    ctx.restore();
  }

  function drawPixel(px, py, tx, ty, color) {
    ctx.fillStyle = color;
    ctx.fillRect(px + tx * PIXEL_SCALE, py + ty * PIXEL_SCALE, PIXEL_SCALE, PIXEL_SCALE);
  }

  function drawDecorTile(px, py, decor) {
    if (decor === DECOR_TALL_GRASS) {
      let blades = [
        [2, 13, "#4e862c"], [2, 14, "#4e862c"], [2, 15, "#3b7d23"],
        [5, 11, "#6db042"], [5, 12, "#5d9b37"], [5, 13, "#5d9b37"], [5, 14, "#4e862c"], [5, 15, "#3b7d23"],
        [8, 10, "#78bc4c"], [8, 11, "#6db042"], [8, 12, "#5d9b37"], [8, 13, "#4e862c"], [8, 14, "#4e862c"], [8, 15, "#3b7d23"],
        [11, 12, "#6db042"], [11, 13, "#5d9b37"], [11, 14, "#4e862c"], [11, 15, "#3b7d23"],
        [13, 13, "#5d9b37"], [13, 14, "#4e862c"], [13, 15, "#3b7d23"],
      ];
      for (let i = 0; i < blades.length; i++) drawPixel(px, py, blades[i][0], blades[i][1], blades[i][2]);
    } else if (decor === DECOR_POPPY) {
      for (let sy = 10; sy <= 15; sy++) drawPixel(px, py, 7, sy, "#3b7d23");
      drawPixel(px, py, 6, 13, "#4c962e");
      drawPixel(px, py, 8, 12, "#4c962e");
      let petals = [
        [6, 7, "#dc2626"], [7, 7, "#ef4444"], [8, 7, "#dc2626"],
        [5, 8, "#ef4444"], [6, 8, "#f87171"], [7, 8, "#1f2937"], [8, 8, "#ef4444"], [9, 8, "#b91c1c"],
        [6, 9, "#b91c1c"], [7, 9, "#dc2626"], [8, 9, "#b91c1c"],
      ];
      for (let i = 0; i < petals.length; i++) drawPixel(px, py, petals[i][0], petals[i][1], petals[i][2]);
    } else if (decor === DECOR_DANDELION) {
      for (let sy = 11; sy <= 15; sy++) drawPixel(px, py, 7, sy, "#3b7d23");
      let dandy = [
        [6, 8, "#fde047"], [7, 8, "#fef08a"], [8, 8, "#fde047"],
        [6, 9, "#eab308"], [7, 9, "#facc15"], [8, 9, "#eab308"],
        [7, 10, "#ca8a04"],
      ];
      for (let i = 0; i < dandy.length; i++) drawPixel(px, py, dandy[i][0], dandy[i][1], dandy[i][2]);
    } else if (decor === DECOR_RED_MUSHROOM) {
      drawPixel(px, py, 7, 14, "#e5e0d5");
      drawPixel(px, py, 8, 14, "#d4cec3");
      drawPixel(px, py, 7, 15, "#e5e0d5");
      drawPixel(px, py, 8, 15, "#d4cec3");
      for (let mx = 5; mx <= 10; mx++) drawPixel(px, py, mx, 13, "#dc2626");
      for (let mx = 6; mx <= 9; mx++) drawPixel(px, py, mx, 12, "#ef4444");
      drawPixel(px, py, 6, 12, "#ffffff");
      drawPixel(px, py, 9, 13, "#ffffff");
    } else if (decor === DECOR_BROWN_MUSHROOM) {
      drawPixel(px, py, 7, 14, "#d6c7b2");
      drawPixel(px, py, 7, 15, "#c4b39b");
      for (let mx = 5; mx <= 9; mx++) drawPixel(px, py, mx, 13, "#8c6239");
      for (let mx = 6; mx <= 8; mx++) drawPixel(px, py, mx, 12, "#a4784c");
    }
  }

  function drawSingleBlock(px, py, type, size) {
    let s = size || TILE_SIZE;
    ctx.imageSmoothingEnabled = false;

    if (type === BLOCK_LAVA) {
      let frameIdx = Math.floor(simTime * 3.5 + px * 0.03) % lavaFrames.length;
      if (frameIdx < 0) frameIdx += lavaFrames.length;
      ctx.drawImage(lavaFrames[frameIdx], px, py + 4, s, s - 4);
      return;
    }

    let tex = blockTextures[type];
    if (tex) {
      ctx.drawImage(tex, Math.round(px), Math.round(py), s, s);
    }
  }

  function drawWorldBlocks() {
    ctx.imageSmoothingEnabled = false;
    for (let r = 0; r < rows; r++) {
      let py = r * TILE_SIZE;
      for (let c = 0; c < cols; c++) {
        let decor = decorGrid[idx(c, r)];
        if (decor !== DECOR_NONE) {
          drawDecorTile(c * TILE_SIZE, py, decor);
        }
        let b = grid[idx(c, r)];
        if (b === BLOCK_AIR) continue;
        drawSingleBlock(c * TILE_SIZE, py, b, TILE_SIZE);
      }
    }

    // Extend deepslate bedrock below rows when mobile camera shifts the world upward
    if (cameraShiftY < -1 && blockTextures[BLOCK_DEEPSLATE]) {
      let extraRows = Math.ceil(-cameraShiftY / TILE_SIZE) + 1;
      for (let er = 0; er < extraRows; er++) {
        let py = (rows + er) * TILE_SIZE;
        for (let c = 0; c < cols; c++) {
          ctx.drawImage(blockTextures[BLOCK_DEEPSLATE], c * TILE_SIZE, py, TILE_SIZE, TILE_SIZE);
        }
      }
    }

    for (let i = 0; i < fallingBlocks.length; i++) {
      let fb = fallingBlocks[i];
      ctx.save();
      ctx.translate(fb.x, fb.y);
      ctx.rotate(fb.angle);
      ctx.imageSmoothingEnabled = false;
      drawSingleBlock(-TILE_SIZE * 0.45, -TILE_SIZE * 0.45, fb.type, TILE_SIZE * 0.9);
      ctx.restore();
    }

    // Flashing Ignited TNT blocks!
    for (let i = 0; i < ignitedTnts.length; i++) {
      let tnt = ignitedTnts[i];
      let flashWhite = Math.floor(tnt.fuse * 14) % 2 === 0;
      let scale = 1 + (1 - Math.max(0, tnt.fuse)) * 0.14;
      let sz = TILE_SIZE * scale;
      drawSingleBlock(tnt.x - sz * 0.5, tnt.y - sz * 0.5, BLOCK_TNT, sz);
      if (flashWhite) {
        ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
        ctx.fillRect(tnt.x - sz * 0.5, tnt.y - sz * 0.5, sz, sz);
      }
    }
  }

  // ============================================================================
  // PIXEL-CRISP MINECRAFT MOBS
  // ============================================================================
  function drawMobBubble(x, y, text) {
    ctx.save();
    ctx.font = "600 10px ui-monospace, SFMono-Regular, Menlo, monospace";
    let w = ctx.measureText(text).width + 12;
    let bx = Math.max(6, Math.min(viewportW - w - 6, Math.round(x - w * 0.5)));
    let by = Math.round(y - 16);
    ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
    ctx.fillRect(bx, by, w, 17);
    ctx.strokeStyle = "rgba(148, 163, 184, 0.4)";
    ctx.strokeRect(bx + 0.5, by + 0.5, w - 1, 16);
    ctx.fillStyle = "#f8fafc";
    ctx.fillText(text, bx + 6, by + 12);
    ctx.restore();
  }

  function drawVillager(m) {
    let x = Math.round(m.x);
    let y = Math.round(m.y);
    let swing = Math.round(Math.sin(m.walkPhase) * 3);

    ctx.save();
    ctx.translate(x, y);

    ctx.fillStyle = "#3d2514";
    ctx.fillRect(-6 + swing, -10, 5, 10);
    ctx.fillRect(1 - swing, -10, 5, 10);

    ctx.fillStyle = "#69462b";
    ctx.fillRect(-8, -28, 16, 19);
    ctx.fillStyle = "#7d5536";
    ctx.fillRect(-6, -26, 12, 15);
    ctx.fillStyle = "#17dd62";
    ctx.fillRect(-2, -15, 4, 4);

    ctx.fillStyle = "#543720";
    ctx.fillRect(-9, -23, 18, 7);
    ctx.fillStyle = "#69462b";
    ctx.fillRect(-7, -22, 14, 5);

    ctx.fillStyle = "#bd8b62";
    ctx.fillRect(-7, -44, 14, 16);
    ctx.fillStyle = "#a87750";
    ctx.fillRect(-7, -44, 14, 3);
    ctx.fillStyle = "#3d2210";
    ctx.fillRect(-6, -38, 12, 2);
    let ex = m.facing * 2;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(-5 + ex, -36, 4, 2);
    ctx.fillRect(1 + ex, -36, 4, 2);
    ctx.fillStyle = "#17dd62";
    ctx.fillRect(-4 + ex, -36, 2, 2);
    ctx.fillRect(2 + ex, -36, 2, 2);
    ctx.fillStyle = "#9e6d47";
    ctx.fillRect(m.facing >= 0 ? 1 : -5, -35, 4, 7);

    ctx.restore();

    if (m.bubbleTimer > 0 && m.bubbleText) {
      drawMobBubble(x, y - 48, m.bubbleText);
    }
  }

  function drawZombie(m) {
    let x = Math.round(m.x);
    let y = Math.round(m.y);
    let swing = Math.round(Math.sin(m.walkPhase) * 4);
    let hurt = m.hurtTimer > 0;

    ctx.save();
    ctx.translate(x, y);

    ctx.fillStyle = hurt ? "#dc2626" : "#43389e";
    ctx.fillRect(-6 + swing, -12, 5, 12);
    ctx.fillRect(1 - swing, -12, 5, 12);
    ctx.fillStyle = "#525252";
    ctx.fillRect(-6 + swing, -2, 5, 2);
    ctx.fillRect(1 - swing, -2, 5, 2);

    ctx.fillStyle = hurt ? "#ef4444" : "#009999";
    ctx.fillRect(-7, -26, 14, 14);
    ctx.fillStyle = hurt ? "#b91c1c" : "#007777";
    ctx.fillRect(-7, -15, 14, 3);

    let armY = -25 + Math.round(Math.sin(simTime * 5 + x * 0.1) * 1.5);
    if (m.facing >= 0) {
      ctx.fillStyle = hurt ? "#ef4444" : "#009999";
      ctx.fillRect(1, armY, 5, 5);
      ctx.fillStyle = hurt ? "#f87171" : "#528238";
      ctx.fillRect(6, armY, 11, 5);
    } else {
      ctx.fillStyle = hurt ? "#ef4444" : "#009999";
      ctx.fillRect(-6, armY, 5, 5);
      ctx.fillStyle = hurt ? "#f87171" : "#528238";
      ctx.fillRect(-17, armY, 11, 5);
    }

    ctx.fillStyle = hurt ? "#ef4444" : "#5b8c3e";
    ctx.fillRect(-8, -42, 16, 16);
    ctx.fillStyle = hurt ? "#b91c1c" : "#3f6628";
    ctx.fillRect(-8, -42, 16, 4);
    ctx.fillRect(-8, -30, 16, 4);
    let zx = m.facing * 2;
    ctx.fillStyle = "#141f0e";
    ctx.fillRect(-5 + zx, -35, 4, 2);
    ctx.fillRect(2 + zx, -35, 4, 2);
    ctx.fillStyle = "#2d4a1e";
    ctx.fillRect(-2 + zx, -32, 4, 2);

    ctx.restore();

    if (m.bubbleTimer > 0 && m.bubbleText) {
      drawMobBubble(x, y - 46, m.bubbleText);
    }
  }

  function drawSpider(m) {
    let x = Math.round(m.x);
    let y = Math.round(m.y);

    if (m.rappelLen > 6) {
      ctx.fillStyle = "rgba(241, 245, 249, 0.8)";
      ctx.fillRect(x - 1, Math.round(m.anchorY - 4), 2, Math.round(y - m.anchorY));
    }

    ctx.save();
    ctx.translate(x, y);

    ctx.strokeStyle = "#0f3842";
    ctx.lineWidth = 2.2;
    for (let side = -1; side <= 1; side += 2) {
      for (let leg = 0; leg < 4; leg++) {
        let wave = Math.sin(m.legPhase + leg * 1.3 + (side > 0 ? 0.8 : 0)) * 3;
        ctx.beginPath();
        ctx.moveTo(side * (5 + leg * 1.2), -2);
        ctx.lineTo(side * (12 + leg * 1.6), -7 + wave * 0.5);
        ctx.lineTo(side * (17 + leg * 1.5), 4 + wave);
        ctx.stroke();
      }
    }

    ctx.fillStyle = "#0b2e36";
    ctx.fillRect(-9 * -m.facing - 5, -8, 12, 9);
    ctx.fillStyle = "#154957";
    ctx.fillRect(-7, -7, 14, 9);

    let ex = m.facing * 3;
    ctx.fillStyle = "#dc2626";
    ctx.fillRect(-4 + ex, -5, 3, 3);
    ctx.fillRect(1 + ex, -5, 3, 3);
    ctx.fillStyle = "#ff4d4d";
    ctx.fillRect(-6 + ex, -3, 2, 2);
    ctx.fillRect(4 + ex, -3, 2, 2);

    ctx.restore();
  }

  function drawGolem(m) {
    let x = Math.round(m.x);
    let y = Math.round(m.y);
    let swing = Math.round(Math.sin(m.walkPhase * 0.85) * 4);

    ctx.save();
    ctx.translate(x, y);

    // Shadow
    ctx.fillStyle = "rgba(15, 23, 42, 0.28)";
    ctx.beginPath();
    ctx.ellipse(0, -1, 15, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Heavy Stone-Iron Legs
    ctx.fillStyle = "#8a837b";
    ctx.fillRect(-8 + swing, -15, 6, 15);
    ctx.fillRect(2 - swing, -15, 6, 15);
    ctx.fillStyle = "#6b655e";
    ctx.fillRect(-8 + swing, -4, 6, 4);
    ctx.fillRect(2 - swing, -4, 6, 4);

    // Narrow Iron Pelvis / Waist
    ctx.fillStyle = "#78716c";
    ctx.fillRect(-6, -21, 12, 6);

    // Broad Towering Iron Golem Chest (#d6d3d1) + Green Vine Moss!
    ctx.fillStyle = "#d6d3d1";
    ctx.fillRect(-13, -38, 26, 18);
    ctx.fillStyle = "#bab3a9";
    ctx.fillRect(-13, -24, 26, 4);
    ctx.fillStyle = "#a39c93";
    ctx.fillRect(-3, -36, 6, 12);

    // Authentic Minecraft Green Vine Moss Pixels across Chest & Shoulder
    ctx.fillStyle = "#4e862c";
    ctx.fillRect(-11, -38, 5, 4);
    ctx.fillRect(-9, -34, 4, 5);
    ctx.fillRect(-6, -29, 4, 5);
    ctx.fillRect(5, -26, 5, 4);
    ctx.fillStyle = "#6db042";
    ctx.fillRect(-10, -37, 3, 3);
    ctx.fillRect(-8, -32, 2, 3);

    // Long Swinging Iron Golem Arms (swing overhead during Zombie Yeet, or hold Red Poppy!)
    let armSwingY = m.attackAnim > 0 ? -Math.round(Math.sin(m.attackAnim * Math.PI) * 26) : 0;
    // Back arm
    ctx.fillStyle = "#b5afa6";
    ctx.fillRect(-17, -37 + armSwingY - swing * 0.6, 5, 27);
    // Front arm
    ctx.fillStyle = "#d6d3d1";
    if (m.poppyTimer > 0) {
      let dir = m.facing;
      ctx.fillRect(dir > 0 ? 10 : -15, -34, 5, 16);
      ctx.fillRect(dir > 0 ? 10 : -22, -22, 12, 5);
      // Pixel Red Poppy held in hand!
      let px = dir > 0 ? 21 : -23;
      ctx.fillStyle = "#3b7d23";
      ctx.fillRect(px, -28, 2, 7);
      ctx.fillStyle = "#ef4444";
      ctx.fillRect(px - 2, -32, 6, 4);
      ctx.fillStyle = "#fde047";
      ctx.fillRect(px, -31, 2, 2);
    } else {
      ctx.fillRect(12, -37 + armSwingY + swing * 0.6, 5, 27);
      ctx.fillStyle = "#4e862c";
      ctx.fillRect(12, -35 + armSwingY + swing * 0.6, 4, 5);
    }

    // Tall Blocky Iron Golem Head + Glowing Red Eyes + Stone Nose
    ctx.fillStyle = "#e5e0d8";
    ctx.fillRect(-7, -53, 14, 15);
    ctx.fillStyle = "#78716c";
    ctx.fillRect(-7, -48, 14, 2); // Heavy brow
    let ex = m.facing * 2;
    ctx.fillStyle = "#dc2626";
    ctx.fillRect(-5 + ex, -46, 3, 2);
    ctx.fillRect(2 + ex, -46, 3, 2);
    // Hanging Iron Golem Nose
    ctx.fillStyle = "#a8a29e";
    ctx.fillRect(m.facing >= 0 ? 0 : -4, -45, 4, 7);

    ctx.restore();

    // Persistent Guardian Overhead Nametag (+ dynamic alert when active)
    let tagLabel =
      m.bubbleTimer > 0 && m.bubbleText
        ? "Guardian: " + m.bubbleText
        : "Guardian 🛡️";
    drawMobBubble(x, y - 57, tagLabel);
  }

  function drawAllMobs() {
    for (let i = 0; i < mobs.length; i++) {
      let m = mobs[i];
      if (m.type === "golem") drawGolem(m);
      else if (m.type === "villager") drawVillager(m);
      else if (m.type === "zombie") drawZombie(m);
      else if (m.type === "spider") drawSpider(m);
    }
  }

  // ============================================================================
  // RENDERING BOTH ROBOTS: Hi3R-VLA (ROVER) & REKI (UR5 ON WHEELS!)
  // ============================================================================
  function drawRobotRollouts(rb) {
    if (rb.rolloutTimer <= 0 || rb.rollouts.length === 0) return;
    let alpha = Math.min(1, rb.rolloutTimer / 0.85);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    for (let i = 0; i < rb.rollouts.length; i++) {
      let ro = rb.rollouts[i];
      ctx.beginPath();
      ctx.moveTo(ro.x0, ro.y0);
      ctx.quadraticCurveTo(ro.cx, ro.cy, ro.x1, ro.y1);
      ctx.setLineDash(ro.selected ? [4, 3] : [2, 4]);
      ctx.lineWidth = ro.selected ? 2 : 1.25;
      ctx.strokeStyle = ro.selected
        ? "rgba(56, 189, 248, " + 0.85 * alpha + ")"
        : "rgba(148, 163, 184, " + 0.4 * alpha + ")";
      ctx.stroke();

      if (ro.selected) {
        ctx.setLineDash([]);
        ctx.fillStyle = "rgba(56, 189, 248, " + 0.9 * alpha + ")";
        ctx.beginPath();
        ctx.arc(ro.x1, ro.y1, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawHeldItemAtGripper(rb, ik) {
    if (rb.heldBlock === BLOCK_AIR) return;
    ctx.imageSmoothingEnabled = false;
    if (rb.heldBlock === BLOCK_DIAMOND_ORE && diamondGemSprite) {
      ctx.drawImage(diamondGemSprite, Math.round(ik.endX - 9), Math.round(ik.endY - 9), 18, 18);
    } else if (rb.heldBlock === BLOCK_EMERALD_ORE && emeraldGemSprite) {
      ctx.drawImage(emeraldGemSprite, Math.round(ik.endX - 9), Math.round(ik.endY - 9), 18, 18);
    } else {
      drawSingleBlock(Math.round(ik.endX - 8), Math.round(ik.endY - 8), rb.heldBlock, 16);
    }
    ctx.imageSmoothingEnabled = true;
  }

  function drawUr5JointCap(x, y, r) {
    // Signature Universal Robots sky-blue circular joint housing cap!
    ctx.fillStyle = "#0369a1";
    ctx.beginPath();
    ctx.arc(x, y, r + 1.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.arc(x, y, r - 0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawRekiUr5Robot(rb) {
    let rx = rb.x;
    let ry = rb.y;
    let scaleX = 1 + rb.squash * 0.45;
    let scaleY = 1 - rb.squash * 0.45;

    ctx.save();
    ctx.imageSmoothingEnabled = true;

    // Headlight glow in cave or at night!
    let rc = Math.max(0, Math.min(cols - 1, Math.floor(rx / TILE_SIZE)));
    if (nightBlend > 0.25 || ry > (rows - surfaceHeights[rc] + 1) * TILE_SIZE) {
      let lightGrad = ctx.createRadialGradient(rx, ry - 20, 4, rx, ry - 20, 76);
      lightGrad.addColorStop(0, "rgba(56, 189, 248, 0.28)");
      lightGrad.addColorStop(1, "rgba(56, 189, 248, 0)");
      ctx.fillStyle = lightGrad;
      ctx.fillRect(rx - 76, ry - 96, 152, 152);
    }

    // Contact shadow
    ctx.fillStyle = "rgba(15, 23, 42, 0.26)";
    ctx.beginPath();
    ctx.ellipse(rx, ry - 1, 17 * scaleX, 3.8, 0, 0, Math.PI * 2);
    ctx.fill();

    // 1. Mobile Wheeled AGV Base (Clearpath Husky / Ridgeback style)
    ctx.save();
    ctx.translate(rx, ry);
    ctx.scale(scaleX, scaleY);

    // Base chassis deck
    ctx.fillStyle = "#1e293b";
    roundRect(ctx, -16, -15, 32, 10, 3);
    ctx.fill();
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Industrial yellow-amber safety bumper stripe + top mounting plate
    ctx.fillStyle = "#f59e0b";
    ctx.fillRect(-14, -10, 28, 2.5);
    ctx.fillStyle = "#94a3b8";
    ctx.fillRect(-12, -17, 24, 2.5);

    // Front LiDAR sensor dome
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(rb.facing * 10 - 3, -20, 6, 3.5);
    ctx.fillStyle = rb.alertType === "guardian" ? "#ef4444" : "#38bdf8";
    ctx.fillRect(rb.facing * 10 - 1.5, -19, 3, 1.5);

    // Two Rubber Wheels with rotating rims
    let wheelPositions = [-10.5, 10.5];
    for (let i = 0; i < wheelPositions.length; i++) {
      let wx = wheelPositions[i];
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.arc(wx, -5.5, 5.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#cbd5e1";
      ctx.beginPath();
      ctx.arc(wx, -5.5, 2.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(wx + Math.cos(rb.wheelPhase) * 2.4, -5.5 + Math.sin(rb.wheelPhase) * 2.4);
      ctx.lineTo(wx - Math.cos(rb.wheelPhase) * 2.4, -5.5 - Math.sin(rb.wheelPhase) * 2.4);
      ctx.stroke();
    }

    // UR5 Base Mounting Cylinder Pedestal
    ctx.fillStyle = "#64748b";
    ctx.fillRect(-4.5, -21, 9, 4.5);

    ctx.restore();

    // 2. Iconic Universal Robots UR5 6-DOF Arm (Silver tubes + Sky-Blue joint caps!)
    let ik = solveArmIK(
      rb.shoulderX,
      rb.shoulderY,
      rb.eeX,
      rb.eeY,
      rb.facing,
      rb.armUpper,
      rb.armLower
    );

    drawHeldItemAtGripper(rb, ik);

    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Upper Arm (UR5 brushed silver cylinder)
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 7.0;
    ctx.beginPath();
    ctx.moveTo(rb.shoulderX, rb.shoulderY);
    ctx.lineTo(ik.elbowX, ik.elbowY);
    ctx.stroke();

    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 4.4;
    ctx.stroke();

    // Forearm (UR5 sleeker silver cylinder)
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 5.8;
    ctx.beginPath();
    ctx.moveTo(ik.elbowX, ik.elbowY);
    ctx.lineTo(ik.endX, ik.endY);
    ctx.stroke();

    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 3.4;
    ctx.stroke();

    // Characteristic UR5 Sky-Blue Joint Caps (Shoulder, Elbow, Wrist)
    drawUr5JointCap(rb.shoulderX, rb.shoulderY, 4.2);
    drawUr5JointCap(ik.elbowX, ik.elbowY, 3.6);
    drawUr5JointCap(ik.endX, ik.endY, 3.0);

    // Robotiq 2F-85 Black Parallel Gripper + Wrist Status LED
    ctx.save();
    ctx.translate(ik.endX, ik.endY);
    ctx.rotate(ik.endAngle);
    let spread = 2.8 + rb.gripperOpen * 4.2;
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(-1, -4, 4, 8);
    // Wrist Camera Status LED
    ctx.fillStyle =
      rb.eyeMood === "alert"
        ? "#f87171"
        : rb.eyeMood === "happy"
        ? "#4ade80"
        : "#38bdf8";
    ctx.fillRect(0.5, -1.5, 2.2, 3);

    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(3, -spread);
    ctx.lineTo(9, -spread * 0.82);
    ctx.moveTo(3, spread);
    ctx.lineTo(9, spread * 0.82);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  function drawHi3rRoverRobot(rb) {
    let rx = rb.x;
    let ry = rb.y;
    let scaleX = 1 + rb.squash * 0.5;
    let scaleY = 1 - rb.squash * 0.5;

    ctx.save();
    ctx.imageSmoothingEnabled = true;

    let rc = Math.max(0, Math.min(cols - 1, Math.floor(rx / TILE_SIZE)));
    if (nightBlend > 0.25 || ry > (rows - surfaceHeights[rc] + 1) * TILE_SIZE) {
      let lightGrad = ctx.createRadialGradient(rx, ry - 18, 4, rx, ry - 18, 74);
      lightGrad.addColorStop(0, "rgba(56, 189, 248, 0.28)");
      lightGrad.addColorStop(1, "rgba(56, 189, 248, 0)");
      ctx.fillStyle = lightGrad;
      ctx.fillRect(rx - 74, ry - 92, 148, 148);
    }

    ctx.fillStyle = "rgba(15, 23, 42, 0.24)";
    ctx.beginPath();
    ctx.ellipse(rx, ry - 1, 15 * scaleX, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(rx, ry);
    ctx.scale(scaleX, scaleY);

    ctx.fillStyle = "#334155";
    roundRect(ctx, -14, -9, 28, 9, 4);
    ctx.fill();
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 1;
    ctx.stroke();

    let wheelXs = [-8.5, 0, 8.5];
    for (let i = 0; i < wheelXs.length; i++) {
      let wx = wheelXs[i];
      ctx.fillStyle = "#94a3b8";
      ctx.beginPath();
      ctx.arc(wx, -4.5, 2.5, 0, Math.PI * 2);
      ctx.fill();
      let spokeX = wx + Math.cos(rb.wheelPhase) * 1.4;
      let spokeY = -4.5 + Math.sin(rb.wheelPhase) * 1.4;
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(spokeX - 0.7, spokeY - 0.7, 1.4, 1.4);
    }

    ctx.fillStyle = "#f8fafc";
    roundRect(ctx, -12, -22, 24, 14, 3);
    ctx.fill();
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = "#2563eb";
    ctx.fillRect(-10, -13, 20, 2.5);

    let headBob = Math.sin(simTime * 5) * (Math.abs(rb.vx) > 5 ? 0.8 : 0.25);
    ctx.save();
    ctx.translate(0, -31 + headBob);

    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-3 * rb.facing, -4);
    ctx.lineTo(-4 * rb.facing, -10);
    ctx.stroke();
    ctx.fillStyle = rb.alertType === "guardian" ? "#ef4444" : "#38bdf8";
    ctx.beginPath();
    ctx.arc(-4 * rb.facing, -11, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    roundRect(ctx, -10, -5, 20, 13.5, 3.5);
    ctx.fill();
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = "#0f172a";
    roundRect(ctx, -7.5 + rb.facing * 1.5, -2.5, 15, 8.5, 2);
    ctx.fill();

    let eyeShiftX = rb.facing * 1.4;
    if (pointer.inside && Math.hypot(pointer.x - rx, pointer.y - ry) < 200) {
      eyeShiftX = Math.max(-2.2, Math.min(2.2, (pointer.x - rx) * 0.02));
    }

    let eyeColor =
      rb.eyeMood === "alert"
        ? "#f87171"
        : rb.eyeMood === "happy"
        ? "#4ade80"
        : "#38bdf8";
    ctx.fillStyle = eyeColor;

    if (rb.blinkDuration > 0) {
      ctx.fillRect(-4 + eyeShiftX, 1.2, 3, 1.2);
      ctx.fillRect(1.5 + eyeShiftX, 1.2, 3, 1.2);
    } else if (rb.eyeMood === "happy") {
      ctx.strokeStyle = eyeColor;
      ctx.lineWidth = 1.5;
      let happyXs = [-3 + eyeShiftX, 3 + eyeShiftX];
      for (let hi = 0; hi < happyXs.length; hi++) {
        ctx.beginPath();
        ctx.arc(happyXs[hi], 2.4, 2, Math.PI, 0);
        ctx.stroke();
      }
    } else {
      let eh = rb.eyeMood === "alert" ? 4.4 : 3.4;
      ctx.fillRect(-4.2 + eyeShiftX, 0, 3, eh);
      ctx.fillRect(1.6 + eyeShiftX, 0, 3, eh);
    }

    ctx.restore();
    ctx.restore();

    let ik = solveArmIK(
      rb.shoulderX,
      rb.shoulderY,
      rb.eeX,
      rb.eeY,
      rb.facing,
      rb.armUpper,
      rb.armLower
    );

    drawHeldItemAtGripper(rb, ik);

    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 5.4;
    ctx.beginPath();
    ctx.moveTo(rb.shoulderX, rb.shoulderY);
    ctx.lineTo(ik.elbowX, ik.elbowY);
    ctx.stroke();
    ctx.strokeStyle = "#f1f5f9";
    ctx.lineWidth = 3.1;
    ctx.stroke();

    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 4.8;
    ctx.beginPath();
    ctx.moveTo(ik.elbowX, ik.elbowY);
    ctx.lineTo(ik.endX, ik.endY);
    ctx.stroke();
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = "#2563eb";
    ctx.beginPath();
    ctx.arc(rb.shoulderX, rb.shoulderY, 3.2, 0, Math.PI * 2);
    ctx.arc(ik.elbowX, ik.elbowY, 2.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(ik.endX, ik.endY);
    ctx.rotate(ik.endAngle);
    let spread = 2.6 + rb.gripperOpen * 4.0;
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -spread);
    ctx.lineTo(6.5, -spread * 0.85);
    ctx.moveTo(0, spread);
    ctx.lineTo(6.5, spread * 0.85);
    ctx.moveTo(0, -spread);
    ctx.lineTo(0, spread);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  function drawPointActFrankaRobot(rb) {
    // Franka Emika Panda 7-DOF Arm (Glossy White shells + Jet-Black oblique joint rings) on Wheeled Base!
    let rx = rb.x;
    let ry = rb.y;
    let scaleX = 1 + rb.squash * 0.45;
    let scaleY = 1 - rb.squash * 0.45;

    ctx.save();
    ctx.imageSmoothingEnabled = true;

    let rc = Math.max(0, Math.min(cols - 1, Math.floor(rx / TILE_SIZE)));
    if (nightBlend > 0.25 || ry > (rows - surfaceHeights[rc] + 1) * TILE_SIZE) {
      let lightGrad = ctx.createRadialGradient(rx, ry - 20, 4, rx, ry - 20, 74);
      lightGrad.addColorStop(0, "rgba(52, 211, 153, 0.26)");
      lightGrad.addColorStop(1, "rgba(52, 211, 153, 0)");
      ctx.fillStyle = lightGrad;
      ctx.fillRect(rx - 74, ry - 94, 148, 148);
    }

    ctx.fillStyle = "rgba(15, 23, 42, 0.26)";
    ctx.beginPath();
    ctx.ellipse(rx, ry - 1, 16 * scaleX, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();

    // 1. Holonomic Mecanum Wheeled Base
    ctx.save();
    ctx.translate(rx, ry);
    ctx.scale(scaleX, scaleY);

    ctx.fillStyle = "#0f172a";
    roundRect(ctx, -15, -14, 30, 9, 3);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    roundRect(ctx, -13, -16.5, 26, 3.5, 2);
    ctx.fill();
    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 1;
    ctx.stroke();

    // Glowing Franka Emika Base Collar Status Ring!
    ctx.fillStyle =
      rb.alertType === "guardian"
        ? "#ef4444"
        : rb.eyeMood === "happy"
        ? "#4ade80"
        : "#10b981";
    ctx.fillRect(-5.5, -19.5, 11, 3);

    let wheelPositions = [-10, 10];
    for (let i = 0; i < wheelPositions.length; i++) {
      let wx = wheelPositions[i];
      ctx.fillStyle = "#1e293b";
      ctx.beginPath();
      ctx.arc(wx, -5, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#94a3b8";
      ctx.beginPath();
      ctx.arc(wx, -5, 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(wx + Math.cos(rb.wheelPhase) * 2.3, -5 + Math.sin(rb.wheelPhase) * 2.3);
      ctx.lineTo(wx - Math.cos(rb.wheelPhase) * 2.3, -5 - Math.sin(rb.wheelPhase) * 2.3);
      ctx.stroke();
    }
    ctx.restore();

    // 2. Franka Panda White Sculpted Links + Jet-Black Joint Rings
    let ik = solveArmIK(
      rb.shoulderX,
      rb.shoulderY,
      rb.eeX,
      rb.eeY,
      rb.facing,
      rb.armUpper,
      rb.armLower
    );

    drawHeldItemAtGripper(rb, ik);

    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Upper Arm (Thick glossy white Franka shell with dark border)
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 8.2;
    ctx.beginPath();
    ctx.moveTo(rb.shoulderX, rb.shoulderY);
    ctx.lineTo(ik.elbowX, ik.elbowY);
    ctx.stroke();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 5.6;
    ctx.stroke();

    // Mid-link black rotational actuator band (7-DOF Panda signature!)
    let midUX = (rb.shoulderX + ik.elbowX) * 0.5;
    let midUY = (rb.shoulderY + ik.elbowY) * 0.5;
    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.arc(midUX, midUY, 3.1, 0, Math.PI * 2);
    ctx.fill();

    // Forearm (Sculpted white Franka forearm)
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 6.8;
    ctx.beginPath();
    ctx.moveTo(ik.elbowX, ik.elbowY);
    ctx.lineTo(ik.endX, ik.endY);
    ctx.stroke();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 4.4;
    ctx.stroke();

    // Black Franka Joint Rings at Shoulder, Elbow, Wrist
    let joints = [
      [rb.shoulderX, rb.shoulderY, 4.0],
      [ik.elbowX, ik.elbowY, 3.6],
      [ik.endX, ik.endY, 3.0],
    ];
    for (let ji = 0; ji < joints.length; ji++) {
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.arc(joints[ji][0], joints[ji][1], joints[ji][2], 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(joints[ji][0], joints[ji][1], joints[ji][2] * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }

    // White Franka Hand Parallel-Jaw Gripper + Grey Finger Pads
    ctx.save();
    ctx.translate(ik.endX, ik.endY);
    ctx.rotate(ik.endAngle);
    let spread = 2.8 + rb.gripperOpen * 4.2;
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 1.3;
    roundRect(ctx, -1, -5, 5, 10, 1.5);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(4, -spread);
    ctx.lineTo(9.5, -spread);
    ctx.moveTo(4, spread);
    ctx.lineTo(9.5, spread);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  function drawSaWamG1Robot(rb) {
    // Unitree G1 Bipedal Humanoid Robot!
    let rx = rb.x;
    let ry = rb.y;
    let walking = Math.abs(rb.vx) > 4 && rb.onGround;
    let stride = walking ? Math.sin(rb.wheelPhase * 1.15) : 0;
    let bob = walking ? Math.abs(Math.cos(rb.wheelPhase * 1.15)) * 1.8 : 0;

    ctx.save();
    ctx.imageSmoothingEnabled = true;

    let rc = Math.max(0, Math.min(cols - 1, Math.floor(rx / TILE_SIZE)));
    if (nightBlend > 0.25 || ry > (rows - surfaceHeights[rc] + 1) * TILE_SIZE) {
      let lightGrad = ctx.createRadialGradient(rx, ry - 28, 4, rx, ry - 28, 76);
      lightGrad.addColorStop(0, "rgba(56, 189, 248, 0.28)");
      lightGrad.addColorStop(1, "rgba(56, 189, 248, 0)");
      ctx.fillStyle = lightGrad;
      ctx.fillRect(rx - 76, ry - 104, 152, 152);
    }

    ctx.fillStyle = "rgba(15, 23, 42, 0.25)";
    ctx.beginPath();
    ctx.ellipse(rx, ry - 1, 13, 3.4, 0, 0, Math.PI * 2);
    ctx.fill();

    // 1. Bipedal Articulated Humanoid Legs (Back leg then Front leg)
    let hipY = ry - 19 - bob + rb.squash * 4;
    let legSigns = [-1, 1];
    for (let li = 0; li < legSigns.length; li++) {
      let s = legSigns[li] * stride;
      let isFront = li === 1;
      let kneeX = rx + s * 5 + rb.facing * 2.5;
      let kneeY = hipY + 9;
      let footX = rx + s * 8.5;
      let footY = ry - 1.5 - Math.max(0, -s * 2.5);

      ctx.lineCap = "round";
      ctx.strokeStyle = isFront ? "#334155" : "#1e293b";
      ctx.lineWidth = 4.8;
      ctx.beginPath();
      ctx.moveTo(rx, hipY);
      ctx.lineTo(kneeX, kneeY);
      ctx.lineTo(footX, footY);
      ctx.stroke();

      ctx.strokeStyle = isFront ? "#cbd5e1" : "#64748b";
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Knee rotary actuator
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.arc(kneeX, kneeY, 2.4, 0, Math.PI * 2);
      ctx.fill();

      // Flat robotic humanoid foot
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(footX - (rb.facing > 0 ? 2 : 6), footY - 1.5, 8, 3);
    }

    // 2. Back Counter-Swinging Arm
    let shoulderY = hipY - 14;
    let backArmX = rx - stride * 7 - rb.facing * 2;
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(rx, shoulderY);
    ctx.lineTo(backArmX, shoulderY + 12);
    ctx.stroke();

    // 3. Unitree G1 Pelvis, Waist Actuator & Sculpted Titanium Chest
    ctx.fillStyle = "#0f172a";
    roundRect(ctx, rx - 5.5, hipY - 3, 11, 5, 2);
    ctx.fill();
    ctx.fillRect(rx - 3, hipY - 7, 6, 5); // Slim waist pitch/yaw actuator

    ctx.fillStyle = "#e2e8f0";
    roundRect(ctx, rx - 7.5, shoulderY - 3, 15, 13, 3.5);
    ctx.fill();
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // G1 dark chest core panel
    ctx.fillStyle = "#1e293b";
    roundRect(ctx, rx - 4.5 + rb.facing * 1.2, shoulderY, 9, 6, 1.5);
    ctx.fill();

    // 4. Unitree G1 Rounded Visor Head + Glowing Cyan LED Bar!
    let headY = shoulderY - 10;
    ctx.fillStyle = "#e2e8f0";
    roundRect(ctx, rx - 6, headY - 5, 12, 11, 5);
    ctx.fill();
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Dark curved face shield
    ctx.fillStyle = "#0f172a";
    roundRect(ctx, rx - 4.5 + rb.facing * 1.8, headY - 3.5, 9, 8, 3.5);
    ctx.fill();

    // Iconic Unitree G1 Horizontal Glowing Visor Strip
    ctx.fillStyle =
      rb.eyeMood === "alert"
        ? "#f87171"
        : rb.eyeMood === "happy"
        ? "#4ade80"
        : "#38bdf8";
    ctx.fillRect(rx - 3 + rb.facing * 2.2, headY - 0.5, 6.5, 2.2);

    // 5. Front 2-DOF IK Dexterous Humanoid Arm
    let ik = solveArmIK(
      rb.shoulderX,
      rb.shoulderY,
      rb.eeX,
      rb.eeY,
      rb.facing,
      rb.armUpper,
      rb.armLower
    );

    drawHeldItemAtGripper(rb, ik);

    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 5.0;
    ctx.beginPath();
    ctx.moveTo(rb.shoulderX, rb.shoulderY);
    ctx.lineTo(ik.elbowX, ik.elbowY);
    ctx.lineTo(ik.endX, ik.endY);
    ctx.stroke();

    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 2.6;
    ctx.stroke();

    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.arc(rb.shoulderX, rb.shoulderY, 3.0, 0, Math.PI * 2);
    ctx.arc(ik.elbowX, ik.elbowY, 2.4, 0, Math.PI * 2);
    ctx.fill();

    // Dexterous G1 Hand
    ctx.save();
    ctx.translate(ik.endX, ik.endY);
    ctx.rotate(ik.endAngle);
    let spread = 2.2 + rb.gripperOpen * 3.2;
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -spread);
    ctx.lineTo(5.5, -spread * 0.8);
    ctx.moveTo(0, spread);
    ctx.lineTo(5.5, spread * 0.8);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  function drawAllRobotsAndBubbles() {
    for (let i = 0; i < robots.length; i++) {
      let rb = robots[i];
      drawRobotRollouts(rb);
      if (rb.modelType === "ur5") {
        drawRekiUr5Robot(rb);
      } else if (rb.modelType === "franka") {
        drawPointActFrankaRobot(rb);
      } else if (rb.modelType === "g1") {
        drawSaWamG1Robot(rb);
      } else {
        drawHi3rRoverRobot(rb);
      }
    }

    // Sort robots left-to-right for clean, non-overlapping HUD card placement!
    let sortedRobots = robots.slice().sort(function (a, b) {
      return a.x - b.x;
    });
    // Seed placedRects with Guardian's nametag so robot HUDs never overlap Guardian!
    let placedRects = [];
    for (let mi = 0; mi < mobs.length; mi++) {
      if (mobs[mi].type === "golem") {
        placedRects.push({
          x: mobs[mi].x - 95,
          y: mobs[mi].y - 75,
          w: 190,
          h: 22,
        });
      }
    }
    let progressPrefix = "RoboProgress predicted progress:";

    for (let i = 0; i < sortedRobots.length; i++) {
      let rb = sortedRobots[i];
      let padX = 7;
      ctx.save();
      ctx.font = "600 10.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

      let mainLabel =
        rb.promptText.length > 44
          ? rb.promptText.slice(0, 43) + '…"'
          : rb.promptText;
      let mainTextW = ctx.measureText(mainLabel).width;

      ctx.font = "500 9px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
      let prefixW = ctx.measureText(progressPrefix).width;

      let boxW = Math.max(mainTextW + padX * 2 + 6, prefixW + 96);
      let hasAlert = rb.alertTimer > 0 && rb.alertText;
      let boxH = hasAlert ? 45 : 32;

      let extraLift = rb.modelType === "g1" ? 8 : 0;
      for (let mi = 0; mi < mobs.length; mi++) {
        let mob = mobs[mi];
        let mobHasTag = mob.type === "golem" || (mob.bubbleTimer > 0 && mob.bubbleText);
        if (
          mobHasTag &&
          Math.abs(mob.x - rb.x) < boxW * 0.52 + 34 &&
          Math.abs(mob.y - rb.y) < 66
        ) {
          extraLift = Math.max(extraLift, mob.type === "golem" ? 34 : 26);
        }
      }

      let bx = Math.round(rb.x - boxW * 0.5);
      bx = Math.max(8, Math.min(viewportW - boxW - 8, bx));
      let by = Math.round(rb.y - 64 - extraLift - boxH);

      for (let pass = 0; pass < 4; pass++) {
        for (let pi = 0; pi < placedRects.length; pi++) {
          let pr = placedRects[pi];
          let overlapX = bx < pr.x + pr.w + 6 && bx + boxW + 6 > pr.x;
          let overlapY = by < pr.y + pr.h + 5 && by + boxH + 5 > pr.y;
          if (overlapX && overlapY) {
            by = pr.y - boxH - 5;
          }
        }
      }

      let minWorldY = Math.round(54 / viewScale - cameraShiftY);
      let maxWorldY = Math.round(viewportH - boxH - 8 - cameraShiftY);
      by = Math.max(minWorldY, Math.min(maxWorldY, by));
      placedRects.push({ x: bx, y: by, w: boxW, h: boxH });

      ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
      roundRect(ctx, bx, by, boxW, boxH, 7);
      ctx.fill();

      let idBorder = "rgba(148, 163, 184, 0.38)";
      let idTitleColor = "#f8fafc";
      if (rb.id === "reki") {
        idBorder = "rgba(56, 189, 248, 0.55)";
        idTitleColor = "#bae6fd";
      } else if (rb.id === "pointact") {
        idBorder = "rgba(52, 211, 153, 0.55)";
        idTitleColor = "#a7f3d0";
      } else if (rb.id === "sawam") {
        idBorder = "rgba(251, 191, 36, 0.55)";
        idTitleColor = "#fde68a";
      }

      ctx.strokeStyle =
        rb.alertType === "guardian"
          ? "rgba(248, 113, 113, 0.88)"
          : rb.alertType === "success"
          ? "rgba(74, 222, 128, 0.82)"
          : idBorder;
      ctx.lineWidth = 1;
      ctx.stroke();

      // Line 1: Model Name + Task
      ctx.font = "600 10.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
      ctx.fillStyle = idTitleColor;
      ctx.fillText(mainLabel, bx + padX, by + 13);

      // Line 2: "RoboProgress predicted progress:" + [bar] + %
      ctx.font = "500 9px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
      ctx.fillStyle = "#cbd5e1";
      ctx.fillText(progressPrefix, bx + padX, by + 25.5);

      let barX = bx + padX + prefixW + 5;
      let barY = by + 20.5;
      let barW = Math.max(38, boxW - (padX + prefixW + 5) - padX - 28);
      let barH = 4.5;

      ctx.fillStyle = "rgba(148, 163, 184, 0.28)";
      roundRect(ctx, barX, barY, barW, barH, 2.5);
      ctx.fill();

      let progClamp = Math.max(0, Math.min(1, rb.progress));
      ctx.fillStyle =
        rb.alertType === "guardian"
          ? "#f87171"
          : progClamp >= 0.98
          ? "#4ade80"
          : "#38bdf8";
      roundRect(ctx, barX, barY, Math.max(4, barW * progClamp), barH, 2.5);
      ctx.fill();

      ctx.fillStyle = "#e2e8f0";
      ctx.fillText(Math.round(progClamp * 100) + "%", barX + barW + 4, by + 25.5);

      // Line 3: Alert / Guardian / Reward
      if (hasAlert) {
        ctx.font = '600 9.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.fillStyle =
          rb.alertType === "guardian"
            ? "#fca5a5"
            : rb.alertType === "success"
            ? "#86efac"
            : "#7dd3fc";
        ctx.fillText(rb.alertText, bx + padX, by + 38.5);
      }

      ctx.restore();
    }
  }

  function drawWeatherEffectsAndParticles() {
    ctx.imageSmoothingEnabled = false;

    // Slanted Pixel Minecraft Rain!
    if (isRaining) {
      ctx.strokeStyle = "rgba(96, 165, 250, 0.65)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < rainDrops.length; i++) {
        let rd = rainDrops[i];
        ctx.moveTo(rd.x, rd.y);
        ctx.lineTo(rd.x - 3, rd.y + 13);
      }
      ctx.stroke();
    }

    // Lightning Bolt + Sky Flash!
    if (lightningBolt) {
      let flashAlpha = Math.min(0.35, lightningBolt.timer);
      ctx.fillStyle = "rgba(224, 242, 254, " + flashAlpha + ")";
      ctx.fillRect(0, 0, viewportW, viewportH);

      ctx.save();
      ctx.strokeStyle = "#fef08a";
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let i = 0; i < lightningBolt.segments.length; i++) {
        let seg = lightningBolt.segments[i];
        ctx.moveTo(seg.x0, seg.y0);
        ctx.lineTo(seg.x1, seg.y1);
      }
      ctx.stroke();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    // Particles & Musical Dance Notes
    for (let i = 0; i < particles.length; i++) {
      let p = particles[i];
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      if (p.glyph) {
        ctx.font = "bold 14px sans-serif";
        ctx.fillText(p.glyph, Math.round(p.x), Math.round(p.y));
      } else {
        ctx.fillRect(Math.round(p.x - p.size * 0.5), Math.round(p.y - p.size * 0.5), p.size, p.size);
      }
    }
    ctx.globalAlpha = 1;

    if (pointer.inside && pointer.HoverBackground) {
      let hc = Math.floor(pointer.x / TILE_SIZE);
      let hr = Math.floor(pointer.y / TILE_SIZE);
      if (inBounds(hc, hr)) {
        ctx.strokeStyle =
          activeBrush === "erase"
            ? "rgba(239, 68, 68, 0.65)"
            : "rgba(56, 189, 248, 0.55)";
        ctx.lineWidth = 2;
        ctx.strokeRect(hc * TILE_SIZE + 1, hr * TILE_SIZE + 1, TILE_SIZE - 2, TILE_SIZE - 2);
      }
    }
  }

  function roundRect(context, x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.lineTo(x + w - r, y);
    context.quadraticCurveTo(x + w, y, x + w, y + r);
    context.lineTo(x + w, y + h - r);
    context.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    context.lineTo(x + r, y + h);
    context.quadraticCurveTo(x, y + h, x, y + h - r);
    context.lineTo(x, y + r);
    context.quadraticCurveTo(x, y, x + r, y);
    context.closePath();
  }

  // ============================================================================
  // INTERACTION, MOBILE CAMERA FRAMING & UI WIRING
  // ============================================================================
  function computeTargetCameraShiftY() {
    if (screenW > 820 || isPlayground || rows === 0) return 0;

    let heroWin = document.querySelector(".world-window--hero");
    let midWin = document.querySelector(".world-window--mid");
    // Center of village + upper cavern in virtual world coordinates
    let actionWorldY = (rows - 5.2) * TILE_SIZE;

    let maxScroll = Math.max(1, document.documentElement.scrollHeight - screenH);
    let scrollRatio = Math.max(0, Math.min(1, window.scrollY / maxScroll));

    // If user is near the bottom panoramic reveal, rest naturally at 0
    if (scrollRatio > 0.86) {
      let tailT = (scrollRatio - 0.86) / 0.14;
      let midTarget = -Math.max(0, actionWorldY - (screenH * 0.58) / viewScale);
      return midTarget * (1 - tailT);
    }

    // Frame whichever World Window is currently closest to the viewport!
    if (heroWin) {
      let hr = heroWin.getBoundingClientRect();
      if (hr.bottom > 64 && hr.top < screenH * 0.75) {
        let heroCenterVirtualY = ((hr.top + hr.bottom) * 0.5) / viewScale;
        return Math.min(0, heroCenterVirtualY - actionWorldY);
      }
    }

    if (midWin) {
      let mr = midWin.getBoundingClientRect();
      if (mr.bottom > 56 && mr.top < screenH - 30) {
        let clampedCenterScreen = Math.max(160, Math.min(screenH - 140, (mr.top + mr.bottom) * 0.5));
        let midCenterVirtualY = clampedCenterScreen / viewScale;
        return Math.min(0, midCenterVirtualY - actionWorldY);
      }
    }

    // Smooth interpolation between hero height and bottom stage while scrolling inside cards
    let topShift = Math.min(0, (340 / viewScale) - actionWorldY);
    let smooth = scrollRatio * scrollRatio * (3 - 2 * scrollRatio);
    return topShift * (1 - smooth);
  }

  function updateCameraShift(lerpAlpha) {
    let target = computeTargetCameraShiftY();
    cameraShiftY += (target - cameraShiftY) * lerpAlpha;
    if (Math.abs(target - cameraShiftY) < 0.4) cameraShiftY = target;
  }

  function isEventOverReadingCard(target) {
    if (!target || isPlayground) return false;
    let selector =
      screenW <= 820
        ? ".topbar, .sidebar, .section, .craftbot-dock, a, button"
        : ".topbar, .sidebar, .content, .craftbot-dock, a, button";
    return Boolean(target.closest(selector));
  }

  function screenToWorld(clientX, clientY) {
    return {
      x: clientX / viewScale,
      y: clientY / viewScale - cameraShiftY,
    };
  }

  function handleWorldClick(clientX, clientY, isRightClick) {
    let c = Math.floor(clientX / TILE_SIZE);
    let r = Math.floor(clientY / TILE_SIZE);
    if (!inBounds(c, r)) return;

    let clickedZombie = findClosestMob(clientX, clientY + 14, "zombie", 26);
    if (clickedZombie) {
      bonkZombie(findClosestRobot(clientX, clientY), clickedZombie);
      return;
    }
    let clickedGolem = findClosestMob(clientX, clientY + 24, "golem", 30);
    if (clickedGolem) {
      clickedGolem.poppyTimer = 2.8;
      clickedGolem.bubbleText = "Offering poppy 🌹";
      clickedGolem.bubbleTimer = 2.6;
      spawnParticles(clickedGolem.x, clickedGolem.y - 36, "#ef4444", 10, 0.75);
      return;
    }
    let clickedVillager = findClosestMob(clientX, clientY + 18, "villager", 26);
    if (clickedVillager) {
      clickedVillager.vy = -180;
      clickedVillager.onGround = false;
      clickedVillager.bubbleText = VILLAGER_QUIPS[Math.floor(Math.random() * VILLAGER_QUIPS.length)];
      clickedVillager.bubbleTimer = 2.8;
      spawnParticles(clickedVillager.x, clickedVillager.y - 32, "#17dd62", 8, 0.7);
      return;
    }

    let existing = getBlock(c, r);

    if (isRightClick || activeBrush === "erase") {
      if (existing !== BLOCK_AIR && BLOCK_META[existing] && BLOCK_META[existing].breakable) {
        let meta = BLOCK_META[existing];
        spawnParticles(
          (c + 0.5) * TILE_SIZE,
          (r + 0.5) * TILE_SIZE,
          meta.particle,
          12,
          0.9
        );
        setBlock(c, r, BLOCK_AIR);
        decorGrid[idx(c, r)] = DECOR_NONE;
      }
      return;
    }

    if (isPlayground && (activeBrush === "lava" || activeBrush === "torch")) {
      let placeType = activeBrush === "lava" ? BLOCK_LAVA : BLOCK_TORCH;
      setBlock(c, r, placeType);
      if (placeType === BLOCK_LAVA && !lavaCols.includes(c)) lavaCols.push(c);
      spawnParticles(clientX, clientY, "#f58618", 8, 0.7);
      return;
    }

    if (existing !== BLOCK_AIR && BLOCK_META[existing] && BLOCK_META[existing].breakable) {
      let meta = BLOCK_META[existing];
      spawnParticles(
        (c + 0.5) * TILE_SIZE,
        (r + 0.5) * TILE_SIZE,
        meta.particle,
        12,
        0.9
      );
      setBlock(c, r, BLOCK_AIR);
      decorGrid[idx(c, r)] = DECOR_NONE;
      return;
    }

    let spawnType = STACKABLE_MC_BLOCKS[Math.floor(Math.random() * STACKABLE_MC_BLOCKS.length)];
    if (isPlayground) {
      if (activeBrush === "tnt") spawnType = BLOCK_TNT;
      else if (activeBrush === "bookshelf") spawnType = BLOCK_BOOKSHELF;
      else if (activeBrush === "cobble") spawnType = BLOCK_COBBLESTONE;
      else if (activeBrush === "ore") spawnType = BLOCK_DIAMOND_ORE;
    }

    spawnFallingBlock(
      clientX,
      clientY,
      (Math.random() - 0.5) * 28,
      -40,
      spawnType,
      false,
      null
    );

    if (STACKABLE_MC_BLOCKS.includes(spawnType)) {
      setTimeout(function () {
        let responder = findClosestRobot(clientX, clientY);
        let landed = findNearestBlockForRobot(responder, function (b, bc) {
          return b === spawnType && Math.abs(bc - c) <= 1;
        });
        if (landed && responder.alertType !== "guardian" && responder.taskName !== "dance") {
          let landedInCave = landed.r > rows - surfaceHeights[landed.c] + 1;
          let steps = []
            .concat(buildWaypointsBetweenLayers(responder, landed.c, landedInCave))
            .concat([{ type: "pickup", c: landed.c, r: landed.r }]);
          if (landedInCave) {
            steps.push({ type: "move_exact", c: Math.min(cols - 4, shaftCol + 5), layer: "cave" });
            steps.push({ type: "move_exact", c: shaftCol - 1, layer: "surface" });
          }
          steps.push({ type: "move_near", c: padCol, layer: "surface" });
          steps.push({ type: "place", c: padCol, r: getPedestalStackTopRow(padCol), allowSlip: true });
          steps.push({ type: "celebrate" });
          setPlan(responder, "stack dropped block", "user_block", steps);
        }
      }, 650);
    }
  }

  function setPlaygroundMode(enabled) {
    isPlayground = enabled;
    document.body.classList.toggle("playground-active", isPlayground);
    let toggleBtn = document.getElementById("playground-toggle");
    if (toggleBtn) {
      toggleBtn.setAttribute("aria-pressed", String(isPlayground));
      let labelSpan = toggleBtn.querySelector(".playground-toggle__label");
      if (labelSpan) {
        labelSpan.textContent = isPlayground ? "Exit Playground" : "Playground";
      }
    }
    if (isPlayground && isPaused) {
      setPaused(false);
    }
  }

  function setPaused(paused) {
    isPaused = paused;
    let pauseBtn = document.getElementById("craftbot-pause");
    if (pauseBtn) {
      pauseBtn.setAttribute("aria-pressed", String(isPaused));
      pauseBtn.title = isPaused ? "Resume robot animation" : "Pause robot animation";
      pauseBtn.textContent = isPaused ? "▶" : "❚❚";
    }
  }

  function bindUiControls() {
    window.addEventListener("mousemove", function (e) {
      pointer.inside = true;
      let wpt = screenToWorld(e.clientX, e.clientY);
      let moved = Math.hypot(wpt.x - pointer.lastMoveX, wpt.y - pointer.lastMoveY);
      if (moved > 5) {
        pointer.stillTimer = Math.min(0, pointer.stillTimer);
        pointer.lastMoveX = wpt.x;
        pointer.lastMoveY = wpt.y;
      }
      pointer.x = wpt.x;
      pointer.y = wpt.y;
      pointer.HoverBackground = !isEventOverReadingCard(e.target);
    });

    window.addEventListener("mouseleave", function () {
      pointer.inside = false;
    });

    window.addEventListener("pointerdown", function (e) {
      if (e.button === 2) return;
      if (isEventOverReadingCard(e.target)) return;
      if (e.target.closest(".craftbot-dock")) return;
      let wpt = screenToWorld(e.clientX, e.clientY);
      handleWorldClick(wpt.x, wpt.y, false);
    });

    window.addEventListener("contextmenu", function (e) {
      if (!isPlayground || e.target.closest(".craftbot-dock, .topbar")) return;
      e.preventDefault();
      let wpt = screenToWorld(e.clientX, e.clientY);
      handleWorldClick(wpt.x, wpt.y, true);
    });

    window.addEventListener(
      "scroll",
      function () {
        if (screenW <= 820 && isPaused) {
          updateCameraShift(1);
          renderFrame();
        }
      },
      { passive: true }
    );

    let toggleBtn = document.getElementById("playground-toggle");
    if (toggleBtn) {
      toggleBtn.addEventListener("click", function () {
        setPlaygroundMode(!isPlayground);
      });
    }

    let exitBtn = document.getElementById("playground-exit");
    if (exitBtn) {
      exitBtn.addEventListener("click", function () {
        setPlaygroundMode(false);
      });
    }

    let pauseBtn = document.getElementById("craftbot-pause");
    if (pauseBtn) {
      setPaused(isPaused);
      pauseBtn.addEventListener("click", function () {
        setPaused(!isPaused);
      });
    }

    let resetBtn = document.getElementById("craftbot-reset");
    if (resetBtn) {
      resetBtn.addEventListener("click", function () {
        fallingBlocks.length = 0;
        isNight = false;
        isRaining = false;
        syncEventButtonState("toggle_night", false);
        syncEventButtonState("toggle_rain", false);
        for (let i = 0; i < robots.length; i++) robots[i].heldBlock = BLOCK_AIR;
        buildWorld(false);
        for (let i = 0; i < robots.length; i++) scheduleNextAutonomousTask(robots[i]);
      });
    }

    // Target Robot Selector ("both" | "hi3r" | "reki")
    document.querySelectorAll("[data-vla-target]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        targetRobotSelection = btn.getAttribute("data-vla-target") || "both";
        document.querySelectorAll("[data-vla-target]").forEach(function (b) {
          b.classList.toggle("is-active", b === btn);
        });
      });
    });

    // Curated Pre-Defined VLA Task Buttons!
    document.querySelectorAll("[data-vla-task]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        let taskKind = btn.getAttribute("data-vla-task");
        if (taskKind) dispatchPredefinedTaskToSelectedRobots(taskKind);
      });
    });

    // World Events & Spawners!
    document.querySelectorAll("[data-vla-event]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        let ev = btn.getAttribute("data-vla-event");
        if (ev) triggerWorldEvent(ev);
      });
    });

    // World Click Brushes
    document.querySelectorAll("[data-vla-brush]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        activeBrush = btn.getAttribute("data-vla-brush") || "tnt";
        document.querySelectorAll("[data-vla-brush]").forEach(function (b) {
          b.classList.toggle("is-active", b === btn);
        });
      });
    });

    window.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && isPlayground) {
        setPlaygroundMode(false);
      }
    });
  }

  function resizeCanvas() {
    let prevCols = cols;
    let prevRows = rows;
    screenW = window.innerWidth;
    screenH = window.innerHeight;
    viewScale = screenW <= 640 ? 0.625 : 1;
    viewportW = Math.ceil(screenW / viewScale);
    viewportH = Math.ceil(screenH / viewScale);
    dpr = Math.min(window.devicePixelRatio || 1, 2);

    CANVAS_EL.width = Math.floor(screenW * dpr);
    CANVAS_EL.height = Math.floor(screenH * dpr);
    CANVAS_EL.style.width = screenW + "px";
    CANVAS_EL.style.height = screenH + "px";
    CTX.setTransform(dpr * viewScale, 0, 0, dpr * viewScale, 0, 0);
    CTX.imageSmoothingEnabled = false;

    let nextCols = Math.max(16, Math.ceil(viewportW / TILE_SIZE));
    let nextRows = Math.max(16, Math.ceil(viewportH / TILE_SIZE));
    if (nextCols !== prevCols || nextRows !== prevRows) {
      buildWorld(prevCols > 0);
      initSkyProps();
      for (let i = 0; i < robots.length; i++) {
        if (robots[i].planQueue.length === 0) {
          scheduleNextAutonomousTask(robots[i]);
        }
      }
    }
    updateCameraShift(1);
  }

  // ============================================================================
  // MAIN ANIMATION LOOP
  // ============================================================================
  let lastFrameMs = performance.now();

  function renderFrame() {
    CTX.setTransform(dpr * viewScale, 0, 0, dpr * viewScale, 0, 0);
    drawSkyAndClouds();

    ctx.save();
    ctx.translate(0, Math.round(cameraShiftY));
    drawCaveWallsAndGlow();
    drawWorldBlocks();
    drawAllMobs();
    drawAllRobotsAndBubbles();
    drawWeatherEffectsAndParticles();
    ctx.restore();
  }

  function tick(nowMs) {
    let rawDt = (nowMs - lastFrameMs) / 1000;
    lastFrameMs = nowMs;
    let dt = Math.min(FIXED_DT_CAP, Math.max(0.001, rawDt));

    if (!isPaused) {
      simTime += dt;
      if (pointer.inside) pointer.stillTimer += dt;
      updateCameraShift(Math.min(1, dt * 8));

      for (let i = 0; i < clouds.length; i++) {
        let cl = clouds[i];
        cl.x += cl.speed * (isRaining ? 2.2 : 1) * dt;
        if (cl.x > viewportW + 40) cl.x = -cl.blocks * TILE_SIZE - 20;
      }

      spawnAmbientCaveEmbers(dt);
      updateWeatherAndExplosions(dt);
      updateMobs(dt);
      for (let i = 0; i < robots.length; i++) {
        executeRobotPlan(robots[i], dt);
        updateSingleRobotPhysics(robots[i], dt);
      }
      updateFallingBlocks(dt);
      updateParticles(dt);
      renderFrame();
    }

    requestAnimationFrame(tick);
  }

  // Boot!
  buildMinecraftTextures();
  resizeCanvas();
  bindUiControls();
  for (let i = 0; i < robots.length; i++) {
    scheduleNextAutonomousTask(robots[i]);
  }
  renderFrame();
  requestAnimationFrame(tick);

  let resizeTimer = null;
  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      resizeCanvas();
      renderFrame();
    }, 100);
  });
})();
