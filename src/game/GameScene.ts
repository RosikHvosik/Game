import Phaser from 'phaser';
import { GameOverData } from './types';
import { bindTouchControls } from './touchControls';
import { sfx } from './sfx';
import { createRunId, track } from './analytics';
import { PALETTE, PIXEL_FONT, createOrnamentDivider, createPixelPanel, drawPixelFrame, pixelTextStyle } from './pixelUi';
import {
  drawBlockShield,
  drawRuneAura,
  spawnDashAfterimage,
  spawnFrostShards,
  spawnHealBurst,
  spawnPixelChain,
  spawnPixelRing,
  spawnPixelSparks,
} from './pixelVfx';

// ================================================================
// КОНСТАНТЫ БАЛАНСА VAMPIRE SURVIVORS
// ================================================================

const INTRO_RAMP_SEC = 90;
const WAVE_DURATION_SEC = 330;
const SCORE_GATE_REMAINING_SEC = 30;
const TOTAL_STAGES = 3;
const MAX_WAVE_ENEMIES = 64;
const MAX_LOOSE_CRYSTALS = 180;
const RETIRE_DISTANCE = 1200;
const MAX_LEVEL_COST = 1400;
const HARVEST_KILLS = 6;
const FROST_SPEED_FACTOR = 0.55;
const RAM = { range: 180, warning: 0.7, rush: 0.5, recovery: 1.4, speed: 355 };
const FLANK_WEIGHT = 0.8;

const BALANCE = {
  guardBaseSpeed: 75,
  baseSpawnIntervalMs: 750,
  stage2Score: 260,
};
const STAGE_2_TARGET_SCORE = 1800;
const STAGE_3_TARGET_SCORE = 4000;

interface StageInfo {
  name: string;
  badge: string;
  subtitle: string;
  color: string;
  stroke: string;
  floorTint: number;
}

const STAGES_INFO: Record<number, StageInfo> = {
  1: {
    name: 'ФАЗА 1 — ПРОБУЖДЕНИЕ ПРИНЦА',
    badge: 'ФАЗА 1/3 · ПРОБУЖДЕНИЕ',
    get subtitle() { return `Цель: ${BALANCE.stage2Score} очков для вызова Фазы 2 (собирайте кристаллы и бейте стражей)`; },
    color: PALETTE.sapphireCss,
    stroke: PALETTE.sapphireStrokeCss,
    floorTint: 0xffffff,
  },
  2: {
    name: 'ФАЗА 2 — ВОССТАНИЕ НЕБЕС',
    badge: 'ФАЗА 2/3 · ВОССТАНИЕ НЕБЕС',
    subtitle: 'Фланкеры обходят сбоку. Позже в бой вступят тараны.',
    color: PALETTE.goldCss,
    stroke: PALETTE.goldStrokeCss,
    floorTint: 0xffdf70, // Золотисто-янтарный небесный пол
  },
  3: {
    name: 'ФАЗА 3 — ФИНАЛЬНЫЙ ШТУРМ',
    badge: 'ФАЗА 3/3 · ФИНАЛЬНЫЙ ШТУРМ',
    subtitle: 'Тараны и командиры наступают вместе. Выдержите осаду до выхода маршала.',
    color: PALETTE.crimsonCss,
    stroke: PALETTE.crimsonStrokeCss,
    floorTint: 0xff9494, // Багрово-алый пол
  },
};

// Базовые параметры игрока
const BASE_PLAYER_SPEED = 240;
const BASE_PLAYER_MAX_HP = 100;
const BASE_SWORD_DAMAGE = 35;
const BASE_SWORD_COOLDOWN = 650; // мс между ударами меча
const SLASH_VISUAL_OFFSET = 40;
const SLASH_DURATION_MS = 150;
const SEAL_OFFSET = 225;
const SEAL_TRIGGER_RADIUS = 36;
const SEAL_RADIUS = 145;
const SEAL_DAMAGE = 95;
const SEAL_KNOCKBACK = 95;

const DASH_DISTANCE = 110;
const DASH_RADIUS = 28;
const DASH_COOLDOWN_SEC = 2;
const DASH_DAMAGE_PER_LEVEL = 32;
const TRAIL_STEP = 100;
const TRAIL_OFFSET = 65;
const TRAIL_RADIUS = 58;
const TRAIL_DAMAGE_PER_LEVEL = 18;
const FIRE_PATCH_DURATION_SEC = 1.25;
const FIRE_PATCH_TICK_SEC = 0.35;
const DAGGER_SPEED = 430;
const DAGGER_LIFETIME_SEC = 1.05;
const DAGGER_BASE_COOLDOWN_MS = 1050;
const PARRY_WINDOW_SEC = 0.35;
const PARRY_RADIUS = 115;
const PARRY_EMPOWER_SEC = 3.0;
const CHAIN_BASE_COOLDOWN_MS = 2800;
const CHAIN_RANGE = 165;
const BASE_MAGNET_RADIUS = 100;  // радиус притягивания кристаллов

// Параметры врагов
const GUARD_BASE_HP = 40;
const GUARD_BASE_DAMAGE = 10;

const SCOUT_BASE_HP = 22;
const SCOUT_BASE_SPEED = 145;
const SCOUT_BASE_DAMAGE = 7;

const MARSHAL_HP_MULTIPLIER = 7;
const MARSHAL_SCALE = 2.2;
const COMMANDER_BASE_HP = 140;
const COMMANDER_BASE_SPEED = 60;
const COMMANDER_BASE_DAMAGE = 18;

const ACOLYTE_BASE_HP = 28;
const ACOLYTE_BASE_SPEED = 80;
const ACOLYTE_BASE_DAMAGE = 9;
const ACOLYTE_RANGE = 250;
const ACOLYTE_CAST_CD = 2.6;
const ENEMY_ORB_SPEED = 185;
const ENEMY_ORB_LIFE_SEC = 2.6;

const JUGGERNAUT_BASE_HP = 95;
const JUGGERNAUT_BASE_SPEED = 54;
const JUGGERNAUT_BASE_DAMAGE = 16;
const JUGGERNAUT_BLAST_RADIUS = 95;
const JUGGERNAUT_BLAST_DELAY_MS = 650;

const ALTAR_SPAWN_FIRST_SEC = 24;
const ALTAR_SPAWN_INTERVAL_SEC = 40;
const ALTAR_ACTIVATE_RADIUS = 46;
const ALTAR_AMBUSH_CHANCE = 0.72;
const ALTAR_BUFF_DURATION_SEC = 12;
const ALTAR_SHIELD_DURATION_SEC = 6;

// ================================================================
// ТИПЫ
// ================================================================
type EnemyType = 'guard' | 'scout' | 'commander' | 'flanker' | 'ram' | 'acolyte' | 'juggernaut';

interface Enemy {
  sprite: Phaser.GameObjects.Sprite;
  hpBarBg: Phaser.GameObjects.Rectangle;
  hpBar: Phaser.GameObjects.Rectangle;
  type: EnemyType;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  lastHitTime: number;
  lastOrbHitTime: number;
  alive: boolean;
  frostLeft: number;
  hitFlashLeft: number;
  flankSign: number;
  charge?: { phase: 'chase' | 'warn' | 'dash' | 'recover'; left: number; dx: number; dy: number };
  castCooldown?: number;
  isAltarBoss?: boolean;
}

interface EnemyOrb {
  sprite: Phaser.GameObjects.Sprite;
  vx: number;
  vy: number;
  life: number;
  damage: number;
}

interface AltarObject {
  sprite: Phaser.GameObjects.Sprite;
  aura: Phaser.GameObjects.Graphics;
  x: number;
  y: number;
}

interface Crystal {
  sprite: Phaser.GameObjects.Sprite;
  x: number;
  y: number;
  xpValue: number;
  collected: boolean;
}

interface SkillDef {
  id: string;
  name: string;
  iconFrame: number;
  maxLevel: number;
  getDescription: (lvl: number) => string;
}

interface FirePatch {
  sprite: Phaser.GameObjects.Sprite;
  x: number;
  y: number;
  life: number;
  tickCooldown: number;
  damage: number;
}

interface DaggerProjectile {
  sprite: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  life: number;
  damage: number;
  pierceLeft: number;
  hitIds: Set<Enemy>;
}

// ================================================================
// СЦЕНА В СТИЛЕ VAMPIRE SURVIVORS
// ================================================================
export class GameScene extends Phaser.Scene {
  // Игрок
  private player!: Phaser.GameObjects.Sprite;
  private playerHP = BASE_PLAYER_MAX_HP;
  private playerMaxHP = BASE_PLAYER_MAX_HP;
  private playerSpeed = BASE_PLAYER_SPEED;
  private facingX = 1;
  private facingY = 0;
  private isBlocking = false;
  private lastDamageTime = 0;

  // Опыт и уровни
  private playerLevel = 1;
  private currentXP = 0;
  private nextLevelXP = 20;
  private isLevelingUp = false;

  // Прокачиваемые навыки
  private skills: Record<string, number> = {
    dash: 0, trail: 0, frost: 0, harvest: 0,
    sword: 1,     // Священный клинок
    orbs: 0,      // Орбитальные сферы
    aura: 0,      // Аура света
    smite: 0,     // Небесная молния
    boots: 0,     // Скорость бега
    heart: 0,     // Макс HP и регенерация
    magnet: 0,    // Магнит кристаллов
    daggers: 0,   // Рунические кинжалы
    parry: 0,     // Отражающий щит (парирование)
    chains: 0,    // Цепь душ
  };

  // Способности в бою
  private orbSprites: Phaser.GameObjects.Sprite[] = [];
  private orbAngle = 0;
  private auraGfx: Phaser.GameObjects.Graphics | null = null;
  private auraAngle = 0;
  private auraFlash = 0;
  private blockShieldGfx!: Phaser.GameObjects.Graphics;
  private telegraphGfx!: Phaser.GameObjects.Graphics;
  private firePatches: FirePatch[] = [];
  private daggersList: DaggerProjectile[] = [];
  private enemyOrbs: EnemyOrb[] = [];
  private altar: AltarObject | null = null;
  private altarSpawnTimer = ALTAR_SPAWN_FIRST_SEC;
  private rageBuffLeft = 0;
  private hasteBuffLeft = 0;
  private shieldBuffLeft = 0;
  private pickupStreak = 0;
  private lastPickupTime = 0;
  private finalBoss: Enemy | null = null;
  private seal: Phaser.GameObjects.Container | null = null;
  private dashCooldown = 0;
  private trailDistance = 0;
  private harvestKills = 0;
  private regenElapsed = 0;
  private lastSwordTime = 0;
  private lastAuraTick = 0;
  private lastSmiteTime = 0;
  private lastDaggerTime = 0;
  private lastChainTime = 0;
  private parryWindowLeft = 0;
  private parryEmpowerLeft = 0;
  private wasBlocking = false;
  private attackSprite: Phaser.GameObjects.Sprite | null = null;
  private attackTimer = 0;
  private attackDirX = 1;
  private attackDirY = 0;

  // Таймер зала и волны
  private stage = 1;
  private stageTimer = INTRO_RAMP_SEC;
  private spawnCooldown = 0;
  private kills = 0;
  private totalCrystals = 0;
  private score = 0;
  private transitioning = false;
  private runId = '';
  private runElapsedSec = 0;
  private phase2Tracked = false;
  private phase3Tracked = false;
  private gameOverTracked = false;

  // Бесконечная карта
  private floorTile!: Phaser.GameObjects.TileSprite;

  // Сущности
  private enemies: Enemy[] = [];
  private crystals: Crystal[] = [];

  // UI (с setScrollFactor(0))
  private xpFill!: Phaser.GameObjects.Rectangle;
  private pickupText!: Phaser.GameObjects.Text;
  private xpText!: Phaser.GameObjects.Text;
  private hpFill!: Phaser.GameObjects.Rectangle;
  private hpText!: Phaser.GameObjects.Text;
  private timerText!: Phaser.GameObjects.Text;
  private stageText!: Phaser.GameObjects.Text;
  private targetText!: Phaser.GameObjects.Text;
  private statsText!: Phaser.GameObjects.Text;
  private blockLabel!: Phaser.GameObjects.Text;
  private altarArrow!: Phaser.GameObjects.Text;
  private buffText!: Phaser.GameObjects.Text;
  private upgradeModalContainer: Phaser.GameObjects.Container | null = null;
  private isPaused = false;
  private pauseStartTime = 0;
  private pauseModalContainer: Phaser.GameObjects.Container | null = null;

  // Управление
  private touch!: ReturnType<typeof bindTouchControls>;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd!: Record<'up' | 'down' | 'left' | 'right', Phaser.Input.Keyboard.Key>;
  private keyZ!: Phaser.Input.Keyboard.Key;
  private keyX!: Phaser.Input.Keyboard.Key;
  private keySpace!: Phaser.Input.Keyboard.Key;
  private keyShift!: Phaser.Input.Keyboard.Key;
  private keyEsc!: Phaser.Input.Keyboard.Key;
  private keyP!: Phaser.Input.Keyboard.Key;
  private keyK!: Phaser.Input.Keyboard.Key;
  private key1!: Phaser.Input.Keyboard.Key;
  private key2!: Phaser.Input.Keyboard.Key;
  private key3!: Phaser.Input.Keyboard.Key;

  constructor() {
    super('GameScene');
  }

  // ---------------------------------------------------------------
  // ЗАГРУЗКА СПРАЙТОВ
  // ---------------------------------------------------------------
  preload(): void {
    this.load.spritesheet('player_walk', 'assets/player_walk.png', { frameWidth: 64, frameHeight: 64 });
    this.load.spritesheet('player_death', 'assets/player_death.png', { frameWidth: 64, frameHeight: 64 });
    this.load.spritesheet('guard', 'assets/guard_walk.png', { frameWidth: 64, frameHeight: 64 });
    this.load.spritesheet('guard_death', 'assets/guard_death.png', { frameWidth: 64, frameHeight: 64 });
    this.load.spritesheet('scout', 'assets/scout_walk.png', { frameWidth: 48, frameHeight: 48 });
    this.load.spritesheet('scout_death', 'assets/scout_death.png', { frameWidth: 48, frameHeight: 48 });
    this.load.spritesheet('crystal', 'assets/crystal.png', { frameWidth: 32, frameHeight: 32 });
    this.load.spritesheet('slash', 'assets/slash.png', { frameWidth: 80, frameHeight: 80 });
    this.load.spritesheet('orb', 'assets/orb.png', { frameWidth: 32, frameHeight: 32 });
    this.load.image('floor', 'assets/floor.png');
    this.load.spritesheet('lightning', 'assets/lightning.png', { frameWidth: 48, frameHeight: 128 });
    this.load.spritesheet('fire_trail', 'assets/fire_trail.png', { frameWidth: 48, frameHeight: 48 });
    this.load.image('dagger', 'assets/dagger.png');
    this.load.spritesheet('skill_icons', 'assets/skill_icons.png', { frameWidth: 32, frameHeight: 32 });
    this.load.spritesheet('acolyte', 'assets/acolyte_walk.png', { frameWidth: 48, frameHeight: 48 });
    this.load.spritesheet('acolyte_death', 'assets/acolyte_death.png', { frameWidth: 48, frameHeight: 48 });
    this.load.spritesheet('golem', 'assets/golem_walk.png', { frameWidth: 64, frameHeight: 64 });
    this.load.spritesheet('golem_death', 'assets/golem_death.png', { frameWidth: 64, frameHeight: 64 });
    this.load.spritesheet('enemy_orb', 'assets/enemy_orb.png', { frameWidth: 16, frameHeight: 16 });
    this.load.spritesheet('altar', 'assets/altar.png', { frameWidth: 48, frameHeight: 64 });
  }

  private ensureAnimations(): void {
    if (this.anims.exists('player-walk')) return;
    this.anims.create({
      key: 'player-idle',
      frames: [{ key: 'player_walk', frame: 0 }],
      frameRate: 1,
      repeat: 0,
    });
    this.anims.create({
      key: 'player-walk',
      frames: this.anims.generateFrameNumbers('player_walk', { start: 0, end: 3 }),
      frameRate: 8,
      repeat: -1,
    });
    this.anims.create({
      key: 'player-death',
      frames: this.anims.generateFrameNumbers('player_death', { start: 0, end: 3 }),
      frameRate: 6,
      repeat: 0,
    });
    this.anims.create({
      key: 'sword-slash',
      frames: this.anims.generateFrameNumbers('slash', { start: 0, end: 2 }),
      frameRate: 20,
      repeat: 0,
    });
    this.anims.create({
      key: 'guard-walk',
      frames: this.anims.generateFrameNumbers('guard', { start: 0, end: 3 }),
      frameRate: 7,
      repeat: -1,
    });
    this.anims.create({
      key: 'guard-death',
      frames: this.anims.generateFrameNumbers('guard_death', { start: 0, end: 3 }),
      frameRate: 10,
      repeat: 0,
    });
    this.anims.create({
      key: 'scout-fly',
      frames: this.anims.generateFrameNumbers('scout', { start: 0, end: 1 }),
      frameRate: 8,
      repeat: -1,
    });
    this.anims.create({
      key: 'scout-death',
      frames: this.anims.generateFrameNumbers('scout_death', { start: 0, end: 2 }),
      frameRate: 14,
      repeat: 0,
    });
    this.anims.create({
      key: 'orb-spin',
      frames: this.anims.generateFrameNumbers('orb', { start: 0, end: 1 }),
      frameRate: 6,
      repeat: -1,
    });
    this.anims.create({
      key: 'lightning-strike',
      frames: this.anims.generateFrameNumbers('lightning', { start: 0, end: 2 }),
      frameRate: 18,
      repeat: 0,
    });
    this.anims.create({
      key: 'crystal-pulse',
      frames: this.anims.generateFrameNumbers('crystal', { start: 0, end: 1 }),
      frameRate: 4,
      repeat: -1,
    });
    this.anims.create({
      key: 'fire-trail',
      frames: this.anims.generateFrameNumbers('fire_trail', { start: 0, end: 3 }),
      frameRate: 9,
      repeat: -1,
    });
    this.anims.create({
      key: 'acolyte-walk',
      frames: this.anims.generateFrameNumbers('acolyte', { start: 0, end: 3 }),
      frameRate: 7,
      repeat: -1,
    });
    this.anims.create({
      key: 'acolyte-death',
      frames: this.anims.generateFrameNumbers('acolyte_death', { start: 0, end: 2 }),
      frameRate: 11,
      repeat: 0,
    });
    this.anims.create({
      key: 'golem-walk',
      frames: this.anims.generateFrameNumbers('golem', { start: 0, end: 3 }),
      frameRate: 6,
      repeat: -1,
    });
    this.anims.create({
      key: 'golem-death',
      frames: this.anims.generateFrameNumbers('golem_death', { start: 0, end: 3 }),
      frameRate: 9,
      repeat: 0,
    });
    this.anims.create({
      key: 'enemy-orb-pulse',
      frames: this.anims.generateFrameNumbers('enemy_orb', { start: 0, end: 1 }),
      frameRate: 8,
      repeat: -1,
    });
    this.anims.create({
      key: 'altar-glow',
      frames: this.anims.generateFrameNumbers('altar', { start: 0, end: 1 }),
      frameRate: 3,
      repeat: -1,
    });
  }

  // ---------------------------------------------------------------
  // ИНИЦИАЛИЗАЦИЯ
  // ---------------------------------------------------------------
  create(): void {
    const { width, height } = this.scale;

    // Сброс состояния
    this.playerHP = BASE_PLAYER_MAX_HP;
    this.playerMaxHP = BASE_PLAYER_MAX_HP;
    this.playerSpeed = BASE_PLAYER_SPEED;
    this.playerLevel = 1;
    this.currentXP = 0;
    this.nextLevelXP = 20;
    this.isLevelingUp = false;
    this.stage = 1;
    this.finalBoss = null;
    this.stageTimer = INTRO_RAMP_SEC;
    this.kills = 0;
    this.totalCrystals = 0;
    this.score = 0;
    this.transitioning = false;
    this.runId = createRunId();
    this.runElapsedSec = 0;
    this.phase2Tracked = false;
    this.phase3Tracked = false;
    this.gameOverTracked = false;
    this.enemies = [];
    this.crystals = [];
    this.firePatches = [];
    this.daggersList = [];
    this.enemyOrbs = [];
    this.altar = null;
    this.altarSpawnTimer = ALTAR_SPAWN_FIRST_SEC;
    this.rageBuffLeft = 0;
    this.hasteBuffLeft = 0;
    this.shieldBuffLeft = 0;
    this.orbSprites = [];
    this.orbAngle = 0;
    this.auraGfx = null;
    this.auraAngle = 0;
    this.auraFlash = 0;
    this.attackSprite = null;
    this.attackTimer = 0;
    this.spawnCooldown = 0;

    this.dashCooldown = 0;
    this.trailDistance = 0;
    this.harvestKills = 0;
    this.regenElapsed = 0;
    this.lastDaggerTime = 0;
    this.lastChainTime = 0;
    this.parryWindowLeft = 0;
    this.parryEmpowerLeft = 0;
    this.wasBlocking = false;

    // Сброс навыков
    this.skills = {
      dash: 0, trail: 0, frost: 0, harvest: 0,
      sword: 1,
      orbs: 0,
      aura: 0,
      smite: 0,
      boots: 0,
      heart: 0,
      magnet: 0,
      daggers: 0,
      parry: 0,
      chains: 0,
    };

    // 1. Бесконечная карта (TileSprite)
    this.ensureAnimations();
    this.time.paused = false;
    this.anims.resumeAll();
    this.floorTile = this.add.tileSprite(0, 0, width, height, 'floor')
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(0);
    this.telegraphGfx = this.add.graphics().setDepth(5);
    this.blockShieldGfx = this.add.graphics().setDepth(11);
    this.pickupStreak = 0;
    this.lastPickupTime = 0;

    // 2. Игрок
    this.player = this.add.sprite(0, 0, 'player_walk', 0).setDepth(10);

    this.pickupText = this.add.text(0, 0, '', pixelTextStyle('16px', '#7ef9ff', '#090d16', 3))
      .setOrigin(0.5).setDepth(20).setAlpha(0);

    // 3. Камера плавно следует за Принцем
    this.cameras.main.startFollow(this.player, true, 0.08, 0.08);

    // 4. Интерфейс (зафиксирован на экране через setScrollFactor(0))
    this.buildFixedUI(width, height);
    this.updateStageUI();
    this.updateTargetUI();

    // 5. Управление
    this.setupControls();
    this.touch = bindTouchControls(
      () => !this.isPaused && !this.isLevelingUp && !this.transitioning && this.playerHP > 0,
      () => this.manualSlash(this.touch.state.x, this.touch.state.y),
      () => this.togglePause(),
    );
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.touch.destroy());

    // 6. Таймер обратного отсчёта зала (раз в секунду)
    this.time.addEvent({
      delay: 1000,
      loop: true,
      callback: () => this.tickSecond(),
    });

    // 7. Сброс состояния паузы
    this.isPaused = false;
    this.pauseStartTime = 0;
    if (this.pauseModalContainer) {
      this.pauseModalContainer.destroy();
      this.pauseModalContainer = null;
    }

    // 8. Автоматическая пауза при потере фокуса вкладки браузера
    const onBlur = () => {
      if (!this.isPaused && !this.isLevelingUp && !this.transitioning && this.playerHP > 0) {
        this.pauseGame();
      }
    };
    this.game.events.on(Phaser.Core.Events.BLUR, onBlur);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(Phaser.Core.Events.BLUR, onBlur);
    });

    // 9. Торжественный запуск Фазы 1 и событие старта попытки
    this.placeSeal();
    this.showPhaseStartBanner(1);
    track('game_start', {
      run_id: this.runId,
      stage: 1,
      touch_device: window.matchMedia('(any-pointer: coarse)').matches,
    });
  }

  // ---------------------------------------------------------------
  // ОСНОВНОЙ ЦИКЛ ОБНОВЛЕНИЯ (каждый кадр)
  // ---------------------------------------------------------------
  update(time: number, delta: number): void {
    const testScorePressed = import.meta.env.DEV && Phaser.Input.Keyboard.JustDown(this.keyK);

    // Обработка клавиш паузы (ESC и P)
    if (Phaser.Input.Keyboard.JustDown(this.keyEsc) || Phaser.Input.Keyboard.JustDown(this.keyP)) {
      this.togglePause();
      return;
    }

    // Если игра на паузе, в меню прокачки, игрок погиб или происходит переход зала — останавливаем логику!
    if (this.isPaused || this.isLevelingUp || this.playerHP <= 0 || this.transitioning) {
      return;
    }

    if (testScorePressed) {
      this.addScore(50);
      if (this.transitioning) return;
    }

    // Ограничиваем шаг времени максимум 50 мс для защиты от "телепортации" при лагах или выходе из сна
    const sec = Math.min(delta / 1000, 0.05);
    this.runElapsedSec += sec;

    // Сдвиг бесконечного пола синхронно с камерой
    this.floorTile.tilePositionX = this.cameras.main.scrollX;
    this.floorTile.tilePositionY = this.cameras.main.scrollY;

    // 1. Движение игрока
    this.dashCooldown = Math.max(0, this.dashCooldown - sec);
    this.handleMovement(sec);
    if (this.transitioning) return;
    this.tryTriggerSeal();
    if (this.transitioning) return;

    // 2. Оружие и авто-атаки
    this.updateWeapons(time, sec);
    if (this.transitioning) return;
    this.updateFirePatches(sec);
    if (this.transitioning) return;
    this.updateDaggers(sec);
    if (this.transitioning) return;
    this.updateEnemyOrbs(sec);
    if (this.transitioning) return;
    this.updateAltar(sec);
    if (this.transitioning) return;

    // 3. Таймер визуализации удара
    this.updateAttackVisual(delta);

    // 4. Поведение и движение орды врагов
    this.updateEnemies(time, sec);

    // 5. Сбор кристаллов опыта
    this.updateCrystals(sec);

    // 6. Спавн врагов по таймеру
    this.updateEnemySpawning(delta);
  }

  // ================================================================
  // ДВИЖЕНИЕ И УПРАВЛЕНИЕ
  // ================================================================
  private setupControls(): void {
    if (!this.input.keyboard) throw new Error('Keyboard unavailable');

    this.cursors = this.input.keyboard.createCursorKeys();
    this.wasd = this.input.keyboard.addKeys({
      up:    Phaser.Input.Keyboard.KeyCodes.W,
      down:  Phaser.Input.Keyboard.KeyCodes.S,
      left:  Phaser.Input.Keyboard.KeyCodes.A,
      right: Phaser.Input.Keyboard.KeyCodes.D,
    }) as Record<'up' | 'down' | 'left' | 'right', Phaser.Input.Keyboard.Key>;

    this.keyZ = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.Z);
    this.keyX = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.X);
    this.keySpace = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.keyShift = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT);

    // Клавиши паузы
    this.keyEsc = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);
    this.keyP = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.P);

    // Тестовая клавиша быстрого набора очков для преподавателя
    this.keyK = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.K);

    // Клавиши быстрого выбора навыков
    this.key1 = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ONE);
    this.key2 = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.TWO);
    this.key3 = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.THREE);

    // Ручной удар кликом мыши (только когда не на паузе и не в меню прокачки)
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer, targets: Phaser.GameObjects.GameObject[]) => {
      if (!pointer.wasTouch && targets.length === 0 && pointer.leftButtonDown() && !this.isLevelingUp && !this.isPaused && !this.transitioning && this.playerHP > 0) {
        const worldPt = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
        const cdx = worldPt.x - this.player.x;
        const cdy = worldPt.y - this.player.y;
        const len = Math.hypot(cdx, cdy);
        if (len > 4) {
          this.facingX = cdx / len;
          this.facingY = cdy / len;
        }
        this.manualSlash();
      }
    });
  }

  private handleMovement(sec: number): void {
    let dx = this.touch.state.x;
    let dy = this.touch.state.y;
    if (dx || dy) {
      this.facingX = dx;
      this.facingY = dy;
    }

    if (this.cursors.left.isDown  || this.wasd.left.isDown)  { dx -= 1; this.facingX = -1; this.facingY = 0; }
    if (this.cursors.right.isDown || this.wasd.right.isDown) { dx += 1; this.facingX =  1; this.facingY = 0; }
    if (this.cursors.up.isDown    || this.wasd.up.isDown)    { dy -= 1; this.facingX = 0;  this.facingY = -1; }
    if (this.cursors.down.isDown  || this.wasd.down.isDown)  { dy += 1; this.facingX = 0;  this.facingY =  1; }

    // Поворот спрайта
    if (this.facingX < 0) this.player.setFlipX(true);
    else if (this.facingX > 0) this.player.setFlipX(false);

    // Блок и окно парирования + таймеры баффов алтаря
    this.parryWindowLeft = Math.max(0, this.parryWindowLeft - sec);
    this.parryEmpowerLeft = Math.max(0, this.parryEmpowerLeft - sec);
    this.rageBuffLeft = Math.max(0, this.rageBuffLeft - sec);
    this.hasteBuffLeft = Math.max(0, this.hasteBuffLeft - sec);
    this.shieldBuffLeft = Math.max(0, this.shieldBuffLeft - sec);
    this.updateBuffUI();

    this.isBlocking = this.touch.state.blocking || this.keyX.isDown || this.keyShift.isDown;
    if (this.isBlocking && !this.wasBlocking && this.skills.parry > 0) {
      this.parryWindowLeft = PARRY_WINDOW_SEC;
    }
    this.wasBlocking = this.isBlocking;

    if (this.isBlocking || this.shieldBuffLeft > 0) {
      drawBlockShield(this.blockShieldGfx, this.player.x, this.player.y, this.time.now, this.parryWindowLeft > 0 || this.shieldBuffLeft > 0);
    } else {
      this.blockShieldGfx.clear();
    }
    const dashStatus = this.skills.dash ? (this.dashCooldown > 0 ? `Рывок: ${this.dashCooldown.toFixed(1)} с` : 'Рывок готов') : '';
    const blockHint = this.parryWindowLeft > 0
      ? 'ОКНО ПАРИРОВАНИЯ!'
      : this.isBlocking
        ? 'ЩИТ: -70% УРОНА'
        : this.parryEmpowerLeft > 0
          ? 'ОТВЕТНЫЙ УДАР (x1.75)'
          : dashStatus;
    this.blockLabel.setText(blockHint);

    // Движение без ограничений — бесконечный мир!
    if (dx !== 0 || dy !== 0) {
      this.player.play('player-walk', true);
      const len = Math.hypot(dx, dy);
      const hasteMul = this.hasteBuffLeft > 0 ? 1.4 : 1;
      const speed = (this.isBlocking ? this.playerSpeed * 0.45 : this.playerSpeed) * hasteMul;
      this.player.x += (dx / len) * speed * sec;
      this.player.y += (dy / len) * speed * sec;
      if (this.skills.trail) {
        this.trailDistance += speed * sec;
        if (this.trailDistance >= TRAIL_STEP) {
          this.trailDistance -= TRAIL_STEP;
          const x = this.player.x - dx / len * TRAIL_OFFSET;
          const y = this.player.y - dy / len * TRAIL_OFFSET;
          this.spawnFirePatch(x, y, TRAIL_DAMAGE_PER_LEVEL * this.skills.trail);
        }
      }
    } else {
      this.player.play('player-idle', true);
    }

    // Ручной взмах мечом по пробелу или Z
    if (Phaser.Input.Keyboard.JustDown(this.keySpace) || Phaser.Input.Keyboard.JustDown(this.keyZ)) {
      this.manualSlash(dx, dy);
    }
  }

  // ================================================================
  // СИСТЕМА ОРУЖИЯ (VAMPIRE SURVIVORS)
  // ================================================================
  private updateWeapons(time: number, sec: number): void {
    // 1. АВТО-УДАР КЛИНКОМ (Священный Меч)
    const swordLvl = this.skills.sword;
    const baseCd = Math.max(280, BASE_SWORD_COOLDOWN - (swordLvl - 1) * 60);
    const swordCooldown = this.rageBuffLeft > 0 ? baseCd * 0.75 : baseCd;

    if (time - this.lastSwordTime > swordCooldown) {
      // Ищем ближайшего врага
      const target = this.getClosestEnemy(190);
      if (target) {
        this.lastSwordTime = time;
        const dirX = target.sprite.x - this.player.x;
        const dirY = target.sprite.y - this.player.y;
        const len = Math.hypot(dirX, dirY) || 1;
        this.facingX = dirX / len;
        this.facingY = dirY / len;
        this.performSlash(BASE_SWORD_DAMAGE + (swordLvl - 1) * 15, 80 + swordLvl * 6);
      }
    }

    // 2. ОРБИТАЛЬНЫЕ СФЕРЫ СВЕТА
    const orbCount = this.skills.orbs;
    if (orbCount > 0) {
      this.syncOrbSprites(orbCount);
      const orbSpeed = 3.5 + orbCount * 0.4;
      this.orbAngle += orbSpeed * sec;
      const orbRadius = 78;

      for (let i = 0; i < this.orbSprites.length; i++) {
        const angle = this.orbAngle + (i * 2 * Math.PI) / orbCount;
        const ox = this.player.x + Math.cos(angle) * orbRadius;
        const oy = this.player.y + Math.sin(angle) * orbRadius;
        this.orbSprites[i].setPosition(ox, oy);

        // Столкновение сфер с врагами
        for (const enemy of this.enemies) {
          if (!enemy.alive) continue;
          const dist = Phaser.Math.Distance.Between(ox, oy, enemy.sprite.x, enemy.sprite.y);
          if (dist < 32 && time - enemy.lastOrbHitTime > 320) {
            enemy.lastOrbHitTime = time;
            spawnPixelSparks(this, ox, oy, 0x38bdf8, 4, 20, 170, 4);
            this.damageEnemy(enemy, 20 + orbCount * 6, '#38bdf8');
          }
        }
      }
    }

    // 3. СВЯЩЕННАЯ АУРА (руническое кольцо постоянного урона вокруг героя)
    const auraLvl = this.skills.aura;
    if (auraLvl > 0) {
      const auraRadius = 80 + auraLvl * 18;
      if (!this.auraGfx) {
        this.auraGfx = this.add.graphics().setDepth(4);
      }
      this.auraAngle += sec * 1.4;
      this.auraFlash = Math.max(0, this.auraFlash - sec * 3);

      // Тик урона ауры каждые 400 мс
      if (time - this.lastAuraTick > 400) {
        this.lastAuraTick = time;
        this.auraFlash = 1;
        for (const enemy of this.enemies) {
          if (!enemy.alive) continue;
          const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, enemy.sprite.x, enemy.sprite.y);
          if (dist < auraRadius) {
            spawnPixelSparks(this, enemy.sprite.x, enemy.sprite.y, 0x93c5fd, 3, 16, 160, 3);
            this.damageEnemy(enemy, 10 + auraLvl * 5, '#93c5fd');
          }
        }
      }
      drawRuneAura(this.auraGfx, this.player.x, this.player.y, auraRadius, this.auraAngle, this.auraFlash);
    }

    // 4. КАРА НЕБЕС (Молния)
    const smiteLvl = this.skills.smite;
    if (smiteLvl > 0) {
      const smiteCooldown = Math.max(1200, 3000 - smiteLvl * 400);
      if (time - this.lastSmiteTime > smiteCooldown) {
        const target = this.getClosestEnemy(360);
        if (target) {
          this.lastSmiteTime = time;
          this.strikeLightning(target, 55 + smiteLvl * 25);
        }
      }
    }

    // 5. РЕГЕНЕРАЦИЯ (Сердце)
    const heartLvl = this.skills.heart;
    if (heartLvl > 0) {
      // Пассивное лечение +1 HP каждые 2 секунды за уровень
      this.regenElapsed += sec;
      if (this.regenElapsed >= 2) {
        this.regenElapsed -= 2;
        this.healPlayer(heartLvl * 2);
      }
    }

    // 6. РУНИЧЕСКИЕ КИНЖАЛЫ (веер метательных клинков)
    const daggersLvl = this.skills.daggers;
    if (daggersLvl > 0) {
      const cd = Math.max(480, DAGGER_BASE_COOLDOWN_MS - daggersLvl * 130);
      if (time - this.lastDaggerTime > cd) {
        this.lastDaggerTime = time;
        this.fireDaggers(daggersLvl);
      }
    }

    // 7. ЦЕПЬ ДУШ (цепная руническая вспышка по ближайшим врагам)
    const chainsLvl = this.skills.chains;
    if (chainsLvl > 0) {
      const cd = Math.max(1200, CHAIN_BASE_COOLDOWN_MS - chainsLvl * 400);
      if (time - this.lastChainTime > cd) {
        this.lastChainTime = time;
        this.castSoulChain(chainsLvl);
      }
    }
  }

  private spawnFirePatch(x: number, y: number, damage: number): void {
    const sprite = this.add.sprite(x, y, 'fire_trail', 0).setDepth(4);
    sprite.setScale(TRAIL_RADIUS / 24);
    sprite.play('fire-trail');
    this.hitAlongPath(x, y, 0, 0, 0, TRAIL_RADIUS, damage);
    this.firePatches.push({
      sprite,
      x,
      y,
      life: FIRE_PATCH_DURATION_SEC,
      tickCooldown: FIRE_PATCH_TICK_SEC,
      damage: Math.max(8, Math.round(damage * 0.55)),
    });
  }

  private updateFirePatches(sec: number): void {
    for (const patch of this.firePatches) {
      patch.life -= sec;
      patch.tickCooldown -= sec;
      if (patch.life <= 0.3) {
        patch.sprite.setAlpha(Math.max(0, patch.life / 0.3));
      }
      if (patch.tickCooldown <= 0 && patch.life > 0) {
        patch.tickCooldown = FIRE_PATCH_TICK_SEC;
        this.hitAlongPath(patch.x, patch.y, 0, 0, 0, TRAIL_RADIUS, patch.damage);
      }
      if (patch.life <= 0) {
        patch.sprite.destroy();
      }
    }
    this.firePatches = this.firePatches.filter((p) => p.life > 0);
  }

  private fireDaggers(lvl: number): void {
    const target = this.getClosestEnemy(340);
    const baseAngle = target
      ? Math.atan2(target.sprite.y - this.player.y, target.sprite.x - this.player.x)
      : Math.atan2(this.facingY, this.facingX);
    const count = 1 + lvl;
    const spread = 0.22;
    const damage = 22 + lvl * 10;
    const pierce = 1 + Math.floor(lvl / 2);

    sfx.dagger();
    for (let i = 0; i < count; i++) {
      const offset = (i - (count - 1) / 2) * spread;
      const angle = baseAngle + offset;
      const sprite = this.add.image(this.player.x, this.player.y, 'dagger').setDepth(14);
      sprite.setRotation(angle);
      this.daggersList.push({
        sprite,
        vx: Math.cos(angle) * DAGGER_SPEED,
        vy: Math.sin(angle) * DAGGER_SPEED,
        life: DAGGER_LIFETIME_SEC,
        damage,
        pierceLeft: pierce,
        hitIds: new Set(),
      });
    }
  }

  private updateDaggers(sec: number): void {
    for (const d of this.daggersList) {
      d.life -= sec;
      d.sprite.x += d.vx * sec;
      d.sprite.y += d.vy * sec;
      for (const enemy of this.enemies) {
        if (this.transitioning || d.pierceLeft <= 0) break;
        if (!enemy.alive || d.hitIds.has(enemy)) continue;
        if (Phaser.Math.Distance.Between(d.sprite.x, d.sprite.y, enemy.sprite.x, enemy.sprite.y) < 28) {
          d.hitIds.add(enemy);
          d.pierceLeft--;
          spawnPixelSparks(this, d.sprite.x, d.sprite.y, 0x7ec8e3, 3, 18, 150, 3);
          this.damageEnemy(enemy, d.damage, '#7ec8e3');
        }
      }
      if (d.life <= 0 || d.pierceLeft <= 0) {
        d.sprite.destroy();
      }
    }
    this.daggersList = this.daggersList.filter((d) => d.life > 0 && d.pierceLeft > 0);
  }

  private castSoulChain(lvl: number): void {
    const maxTargets = 2 + lvl;
    const visited = new Set<Enemy>();
    const points: Array<{ x: number; y: number }> = [{ x: this.player.x, y: this.player.y }];
    let curX = this.player.x;
    let curY = this.player.y;

    for (let step = 0; step < maxTargets; step++) {
      let best: Enemy | null = null;
      let bestDist = CHAIN_RANGE + step * 15;
      for (const e of this.enemies) {
        if (!e.alive || visited.has(e)) continue;
        const d = Math.hypot(e.sprite.x - curX, e.sprite.y - curY);
        if (d < bestDist) {
          bestDist = d;
          best = e;
        }
      }
      if (!best) break;
      visited.add(best);
      curX = best.sprite.x;
      curY = best.sprite.y;
      points.push({ x: curX, y: curY });
    }

    if (visited.size === 0) return;
    sfx.chain();
    spawnPixelChain(this, points);
    const dmg = 32 + lvl * 18;
    for (const enemy of visited) {
      spawnPixelSparks(this, enemy.sprite.x, enemy.sprite.y, 0xf0cc7a, 4, 20, 180, 4);
      this.damageEnemy(enemy, dmg, PALETTE.goldCss);
      if (this.transitioning) break;
    }
  }

  private syncOrbSprites(count: number): void {
    while (this.orbSprites.length < count) {
      const s = this.add.sprite(this.player.x, this.player.y, 'orb', 0).setDepth(12);
      s.play('orb-spin');
      this.orbSprites.push(s);
    }
    while (this.orbSprites.length > count) {
      const s = this.orbSprites.pop();
      s?.destroy();
    }
  }

  private strikeLightning(target: Enemy, damage: number): void {
    const tx = target.sprite.x;
    const ty = target.sprite.y;
    const bolt = this.add.sprite(tx, ty - 44, 'lightning', 0).setDepth(18);
    bolt.play('lightning-strike');
    sfx.lightning();
    spawnPixelRing(this, tx, ty + 8, 44, 0x7dd3fc, 220);
    spawnPixelSparks(this, tx, ty, 0xfde047, 7, 34, 240, 4);
    this.cameras.main.shake(120, 0.007);
    this.damageEnemy(target, damage, '#fde047');

    this.time.delayedCall(170, () => {
      bolt.destroy();
    });
  }

  private showDamageText(x: number, y: number, amount: number, color = '#ffffff'): void {
    const label = this.add.text(x + (Math.random() - 0.5) * 12, y, `${amount}`, {
      fontFamily: PIXEL_FONT,
      fontSize: '13px',
      fontStyle: 'bold',
      color,
      stroke: '#090d16',
      strokeThickness: 3,
    }).setOrigin(0.5).setDepth(22);

    this.tweens.add({
      targets: label,
      y: label.y - 22,
      alpha: 0,
      duration: 420,
      ease: 'Cubic.easeOut',
      onComplete: () => label.destroy(),
    });
  }

  private damageEnemy(enemy: Enemy, damage: number, color = '#ffffff', knockX = 0, knockY = 0): void {
    if (!enemy.alive) return;
    const finalDmg = this.rageBuffLeft > 0 ? Math.round(damage * 1.6) : damage;
    enemy.hp -= finalDmg;
    enemy.hitFlashLeft = 0.09;
    enemy.sprite.setTint(0xffffff);
    if (knockX !== 0 || knockY !== 0) {
      enemy.sprite.x += knockX;
      enemy.sprite.y += knockY;
    }
    this.showDamageText(enemy.sprite.x, enemy.sprite.y - 18, Math.round(finalDmg), this.rageBuffLeft > 0 ? PALETTE.goldCss : color);
    if (enemy.hp <= 0) this.killEnemy(enemy);
  }

  private hitAlongPath(x: number, y: number, dx: number, dy: number, length: number, radius: number, damage: number): void {
    for (const enemy of this.enemies) {
      if (this.transitioning) break;
      if (!enemy.alive) continue;
      const ex = enemy.sprite.x - x;
      const ey = enemy.sprite.y - y;
      const along = Phaser.Math.Clamp(ex * dx + ey * dy, 0, length);
      if (Math.hypot(ex - along * dx, ey - along * dy) <= radius) {
        this.damageEnemy(enemy, damage, '#f59e0b');
      }
    }
  }

  private manualSlash(dx = 0, dy = 0): void {
    if (this.transitioning) return;
    if (this.skills.dash && this.dashCooldown === 0) {
      const direction = Math.hypot(dx, dy);
      const nx = direction ? dx / direction : this.facingX;
      const ny = direction ? dy / direction : this.facingY;
      const { x, y } = this.player;
      this.dashCooldown = this.hasteBuffLeft > 0 ? DASH_COOLDOWN_SEC * 0.5 : DASH_COOLDOWN_SEC;
      this.player.setPosition(x + nx * DASH_DISTANCE, y + ny * DASH_DISTANCE);
      this.facingX = nx;
      this.facingY = ny;
      sfx.dash();
      for (const t of [0.15, 0.45, 0.75]) {
        spawnDashAfterimage(this, this.player, x + nx * DASH_DISTANCE * t, y + ny * DASH_DISTANCE * t);
      }
      spawnPixelSparks(this, this.player.x, this.player.y, 0x7dd3fc, 6, 26, 200, 4);
      this.hitAlongPath(x, y, nx, ny, DASH_DISTANCE, DASH_RADIUS, DASH_DAMAGE_PER_LEVEL * this.skills.dash);
      if (this.transitioning) return;
    }
    const swordLvl = this.skills.sword;
    this.performSlash(BASE_SWORD_DAMAGE + (swordLvl - 1) * 15, 80 + swordLvl * 6);
  }

  private performSlash(damage: number, reach: number): void {
    if (this.attackSprite) this.attackSprite.destroy();

    const dirLen = Math.hypot(this.facingX, this.facingY) || 1;
    this.attackDirX = this.facingX / dirLen;
    this.attackDirY = this.facingY / dirLen;
    if (Math.abs(this.attackDirX) > 0.05) {
      this.player.setFlipX(this.attackDirX < 0);
    }

    const vx = this.player.x + this.attackDirX * SLASH_VISUAL_OFFSET;
    const vy = this.player.y + this.attackDirY * SLASH_VISUAL_OFFSET;

    const empowered = this.parryEmpowerLeft > 0;
    if (empowered) {
      this.parryEmpowerLeft = 0;
      damage = Math.round(damage * 1.75);
    }

    this.attackSprite = this.add.sprite(vx, vy, 'slash', 0).setDepth(15);
    this.attackSprite.setRotation(Math.atan2(this.attackDirY, this.attackDirX));
    this.attackSprite.setScale((reach / 86) * (empowered ? 1.2 : 1));
    if (empowered) this.attackSprite.setTint(PALETTE.goldBright);
    else if (this.skills.sword >= 3) this.attackSprite.setTint(0xe0f2fe);
    this.attackSprite.play('sword-slash');
    this.attackTimer = SLASH_DURATION_MS;
    sfx.slash();

    const hx = this.player.x + this.attackDirX * reach;
    const hy = this.player.y + this.attackDirY * reach;

    // Нанесение урона врагам в конусе атаки
    let anyHit = false;
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      const dist = Phaser.Math.Distance.Between(hx, hy, enemy.sprite.x, enemy.sprite.y);
      if (dist < reach + 28) {
        anyHit = true;
        if (this.skills.frost) {
          enemy.frostLeft = this.skills.frost;
          spawnFrostShards(this, enemy.sprite.x, enemy.sprite.y);
        } else {
          spawnPixelSparks(this, enemy.sprite.x, enemy.sprite.y, 0xfef08a, 4, 20, 170, 4);
        }
        this.damageEnemy(
          enemy,
          damage,
          this.skills.frost ? '#67e8f9' : '#f8fafc',
          this.attackDirX * 22,
          this.attackDirY * 22,
        );
      }
    }
    if (anyHit) sfx.hit();
  }

  private updateAttackVisual(delta: number): void {
    if (this.attackTimer > 0) {
      this.attackSprite?.setPosition(
        this.player.x + this.attackDirX * SLASH_VISUAL_OFFSET,
        this.player.y + this.attackDirY * SLASH_VISUAL_OFFSET,
      );
      this.attackTimer -= delta;
      if (this.attackTimer <= 0) {
        this.attackSprite?.destroy();
        this.attackSprite = null;
      }
    }
  }

  private getClosestEnemy(maxRange: number): Enemy | null {
    let closest: Enemy | null = null;
    let minDist = maxRange;

    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, e.sprite.x, e.sprite.y);
      if (d < minDist) {
        minDist = d;
        closest = e;
      }
    }
    return closest;
  }

  // ================================================================
  // СПАВН ВРАГОВ И ВОЛНЫ (ВЫСОКАЯ СЛОЖНОСТЬ)
  // ================================================================
  private updateEnemySpawning(delta: number): void {
    this.spawnCooldown -= delta;
    if (this.spawnCooldown <= 0) {
      // Частота спавна ускоряется с течением времени зала и нарастает с фазой
      const duration = this.stage === 1 ? INTRO_RAMP_SEC : WAVE_DURATION_SEC;
      const progress = 1 - this.stageTimer / duration; // 0.0 -> 1.0

      // Интервал спавна: в Фазе 2 и 3 враги прибывают существенно быстрее
      const stageSpeedBonus = (this.stage - 1) * 115;
      const baseInterval = Math.max(170, BALANCE.baseSpawnIntervalMs - progress * 400 - stageSpeedBonus);
      this.spawnCooldown = baseInterval;

      // Количество спавнящихся за раз врагов
      let count = progress > 0.5 ? 2 : 1;
      if (this.stage === 2) {
        count = progress > 0.6 ? 3 : 2;
      } else if (this.stage >= 3) {
        count = progress > 0.7 ? 4 : progress > 0.25 ? 3 : 2;
      }
      this.enemies = this.enemies.filter(enemy => {
        if (!enemy.alive) return false;
        if (enemy === this.finalBoss || enemy.isAltarBoss || Math.hypot(enemy.sprite.x - this.player.x, enemy.sprite.y - this.player.y) <= RETIRE_DISTANCE) return true;
        enemy.alive = false;
        enemy.sprite.destroy();
        enemy.hpBar.destroy();
        enemy.hpBarBg.destroy();
        return false;
      });
      for (let i = 0; i < count && this.enemies.length < MAX_WAVE_ENEMIES; i++) {
        this.spawnSingleEnemy(progress);
      }
    }
  }

  private spawnSingleEnemy(
    progress: number,
    marshal = false,
    forcedType?: EnemyType,
    customPos?: { x: number; y: number },
    isAltarBoss = false,
  ): Enemy {
    // Враги появляются по кругу за краем экрана (на расстоянии 550–650px) или в заданной точке засады
    const angle = Math.random() * Math.PI * 2;
    const distance = Phaser.Math.Between(550, 650);
    const x = customPos ? customPos.x : this.player.x + Math.cos(angle) * distance;
    const y = customPos ? customPos.y : this.player.y + Math.sin(angle) * distance;

    // Выбор типа врага в зависимости от текущей ФАЗЫ
    let type: EnemyType = forcedType ?? 'guard';
    const roll = Math.random();

    if (forcedType) {
      type = forcedType;
    } else if (marshal) {
      type = 'commander';
    } else if (this.stage === 1) {
      // Фаза 1: в основном стражи, затем подключаются разведчики и редкие жрецы
      if (progress > 0.65 && roll < 0.16) {
        type = 'acolyte';
      } else if (progress > 0.35 && roll < 0.38) {
        type = 'scout';
      } else {
        type = 'guard';
      }
    } else if (roll < 0.18) {
      type = 'flanker';
    } else if (roll < 0.34 && (this.stage === 3 || progress >= 0.35)) {
      type = 'ram';
    } else if (roll < 0.50) {
      type = 'acolyte';
    } else if (roll < 0.65 && (this.stage === 3 || progress >= 0.25)) {
      type = 'juggernaut';
    } else if (roll < 0.80) {
      type = 'scout';
    } else if (roll > (this.stage === 3 ? 0.86 : 0.93)) {
      type = 'commander';
    }

    const visualMap: Record<EnemyType, { tex: string; anim: string }> = {
      guard: { tex: 'guard', anim: 'guard-walk' },
      ram: { tex: 'guard', anim: 'guard-walk' },
      commander: { tex: 'guard', anim: 'guard-walk' },
      scout: { tex: 'scout', anim: 'scout-fly' },
      flanker: { tex: 'scout', anim: 'scout-fly' },
      acolyte: { tex: 'acolyte', anim: 'acolyte-walk' },
      juggernaut: { tex: 'golem', anim: 'golem-walk' },
    };
    const { tex, anim } = visualMap[type];
    const sprite = this.add.sprite(x, y, tex, 0).setDepth(8);
    sprite.play(anim);
    if (isAltarBoss) {
      sprite.setScale(1.6);
      sprite.setTint(PALETTE.goldBright);
    } else if (type === 'commander') {
      sprite.setScale(marshal ? MARSHAL_SCALE : 1.4);
      sprite.setTint(marshal ? 0xfb7185 : 0xfacc15); // Золотой оттенок для командира
    }

    const bw = marshal ? 76 : isAltarBoss ? 64 : type === 'commander' ? 44 : type === 'juggernaut' ? 42 : type === 'guard' ? 34 : 26;
    const hpBarBg = this.add.rectangle(x, y - 28, bw + 2, 6, PALETTE.bgDeep).setDepth(11);
    const hpBar = this.add.rectangle(x, y - 28, bw, 4, PALETTE.emerald).setDepth(12);

    const hpMultiplier = (1 + (this.stage - 1) * 0.45) * (1 + progress * 0.45);
    const dmgMultiplier = 1 + (this.stage - 1) * 0.30 + progress * 0.20;
    let maxHp = GUARD_BASE_HP;
    let speed = BALANCE.guardBaseSpeed;
    let damage = GUARD_BASE_DAMAGE;

    if (type === 'ram') {
      maxHp = 70 * hpMultiplier;
      speed = 105;
      damage = 14 * dmgMultiplier;
    } else if (type === 'scout' || type === 'flanker') {
      maxHp = SCOUT_BASE_HP * hpMultiplier;
      speed = SCOUT_BASE_SPEED * (1 + (this.stage - 1) * 0.1);
      damage = SCOUT_BASE_DAMAGE * dmgMultiplier;
    } else if (type === 'acolyte') {
      maxHp = ACOLYTE_BASE_HP * hpMultiplier;
      speed = ACOLYTE_BASE_SPEED * (1 + (this.stage - 1) * 0.08);
      damage = ACOLYTE_BASE_DAMAGE * dmgMultiplier;
    } else if (type === 'juggernaut') {
      maxHp = JUGGERNAUT_BASE_HP * hpMultiplier;
      speed = JUGGERNAUT_BASE_SPEED * (1 + (this.stage - 1) * 0.06);
      damage = JUGGERNAUT_BASE_DAMAGE * dmgMultiplier;
    } else if (type === 'commander') {
      maxHp = COMMANDER_BASE_HP * hpMultiplier * (marshal ? MARSHAL_HP_MULTIPLIER : 1);
      speed = marshal ? COMMANDER_BASE_SPEED * 1.25 : COMMANDER_BASE_SPEED;
      damage = COMMANDER_BASE_DAMAGE * dmgMultiplier;
    } else {
      maxHp = GUARD_BASE_HP * hpMultiplier;
      speed = BALANCE.guardBaseSpeed * (1 + (this.stage - 1) * 0.1);
      damage = GUARD_BASE_DAMAGE * dmgMultiplier;
    }

    if (isAltarBoss) {
      maxHp *= 3.2;
      damage *= 1.35;
      speed *= 1.15;
    }

    const enemy: Enemy = {
      sprite,
      hpBarBg,
      hpBar,
      type,
      hp: maxHp,
      maxHp,
      speed,
      damage,
      lastHitTime: 0,
      lastOrbHitTime: 0,
      alive: true,
      frostLeft: 0,
      hitFlashLeft: 0,
      flankSign: Math.random() < 0.5 ? -1 : 1,
      charge: type === 'ram' ? { phase: 'chase', left: 0, dx: 0, dy: 0 } : undefined,
      castCooldown: type === 'acolyte' ? 1.2 + Math.random() * 1.2 : undefined,
      isAltarBoss,
    };
    this.enemies.push(enemy);
    return enemy;
  }

  // ================================================================
  // ПОВЕДЕНИЕ ВРАГОВ
  // ================================================================
  private updateEnemies(time: number, sec: number): void {
    this.telegraphGfx.clear();

    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;

      const dx = this.player.x - enemy.sprite.x;
      const dy = this.player.y - enemy.sprite.y;
      const dist = Math.hypot(dx, dy);

      // Разворот в сторону игрока
      enemy.sprite.setFlipX(dx < 0);

      this.moveEnemy(enemy, dx, dy, dist, sec);

      // Телеграф направления броска Тарана
      if (enemy.charge?.phase === 'warn') {
        const tx = enemy.sprite.x + enemy.charge.dx * RAM.range;
        const ty = enemy.sprite.y + enemy.charge.dy * RAM.range;
        this.telegraphGfx.lineStyle(3, 0xef4444, 0.75);
        this.telegraphGfx.lineBetween(enemy.sprite.x, enemy.sprite.y, tx, ty);
        this.telegraphGfx.fillStyle(0xfca5a5, 0.8);
        this.telegraphGfx.fillCircle(tx, ty, 5);
      }

      // Жрец: каст снаряда на дистанции
      if (enemy.type === 'acolyte' && enemy.castCooldown !== undefined) {
        if (dist <= ACOLYTE_RANGE) {
          enemy.castCooldown -= sec;
          if (enemy.castCooldown <= 0.45 && enemy.castCooldown > 0) {
            this.telegraphGfx.lineStyle(2, 0xd4a64a, 0.65);
            this.telegraphGfx.lineBetween(enemy.sprite.x, enemy.sprite.y, this.player.x, this.player.y);
          }
          if (enemy.castCooldown <= 0) {
            enemy.castCooldown = ACOLYTE_CAST_CD;
            this.castEnemyOrb(enemy);
          }
        }
      }

      // Позиция HP-бара
      const barY = enemy.sprite.y - (enemy.type === 'commander' || enemy.isAltarBoss ? 38 : 28);
      enemy.hpBarBg.setPosition(enemy.sprite.x, barY);
      enemy.hpBar.setPosition(enemy.sprite.x, barY);

      const ratio = Math.max(0, enemy.hp / enemy.maxHp);
      const baseW = enemy.hpBarBg.width - 2;
      enemy.hpBar.setSize(baseW * ratio, 4);
      enemy.hpBar.setFillStyle(ratio > 0.5 ? 0x22c55e : ratio > 0.25 ? 0xf59e0b : 0xef4444);

      enemy.hitFlashLeft = Math.max(0, enemy.hitFlashLeft - sec);
      if (enemy.hitFlashLeft > 0) enemy.sprite.setTint(0xffffff);
      else if (enemy.isAltarBoss) enemy.sprite.setTint(PALETTE.goldBright);
      else if (enemy.charge?.phase === 'warn') enemy.sprite.setTint(0xff3636);
      else if (enemy.frostLeft > 0) enemy.sprite.setTint(0x99eaff);
      else if (enemy.type === 'ram') enemy.sprite.setTint(0xfb923c);
      else if (enemy.type === 'flanker') enemy.sprite.setTint(0x86efac);
      else if (enemy.type === 'commander') enemy.sprite.setTint(enemy === this.finalBoss ? 0xfb7185 : 0xfacc15);
      else if (enemy.sprite.isTinted) {
        enemy.sprite.clearTint();
      }

      // Нанесение урона игроку при контакте
      const hitRadius = enemy.type === 'commander' || enemy.isAltarBoss ? 44 : enemy.type === 'juggernaut' ? 38 : 34;
      if (Math.hypot(this.player.x - enemy.sprite.x, this.player.y - enemy.sprite.y) < hitRadius && time - enemy.lastHitTime > 750) {
        enemy.lastHitTime = time;
        this.damagePlayer(enemy.damage);
      }
    }
  }

  private moveEnemy(enemy: Enemy, dx: number, dy: number, dist: number, sec: number): void {
    let nx = dx / (dist || 1);
    let ny = dy / (dist || 1);
    let speed = dist > 2 ? enemy.speed : 0;
    const charge = enemy.charge;
    const slowed = enemy.frostLeft > 0;
    enemy.frostLeft = Math.max(0, enemy.frostLeft - sec);
    if (enemy.type === 'acolyte' && dist <= ACOLYTE_RANGE) {
      speed = 0;
    } else if (enemy.type === 'flanker') {
      const side = enemy.flankSign * FLANK_WEIGHT;
      const norm = Math.hypot(1, side);
      [nx, ny] = [(nx - ny * side) / norm, (ny + nx * side) / norm];
    } else if (charge) {
      charge.left -= sec;
      if (charge.phase === 'chase' && dist <= RAM.range) {
        Object.assign(charge, { phase: 'warn', left: RAM.warning, dx: nx, dy: ny });
      } else if (charge.phase === 'warn' && charge.left <= 0) {
        charge.phase = 'dash';
        charge.left = RAM.rush;
      } else if (charge.phase === 'dash' && charge.left <= 0) {
        charge.phase = 'recover';
        charge.left = RAM.recovery;
      } else if (charge.phase === 'recover' && charge.left <= 0) {
        charge.phase = 'chase';
      }
      if (charge.phase === 'dash') {
        nx = charge.dx;
        ny = charge.dy;
        speed = RAM.speed;
      } else if (charge.phase !== 'chase') speed = 0;
    }
    const step = speed * sec * (slowed ? FROST_SPEED_FACTOR : 1);
    enemy.sprite.x += nx * step;
    enemy.sprite.y += ny * step;
  }

  private castEnemyOrb(enemy: Enemy): void {
    const dx = this.player.x - enemy.sprite.x;
    const dy = this.player.y - enemy.sprite.y;
    const len = Math.hypot(dx, dy) || 1;
    const sprite = this.add.sprite(enemy.sprite.x, enemy.sprite.y, 'enemy_orb', 0).setDepth(13);
    sprite.play('enemy-orb-pulse');
    this.enemyOrbs.push({
      sprite,
      vx: (dx / len) * ENEMY_ORB_SPEED,
      vy: (dy / len) * ENEMY_ORB_SPEED,
      life: ENEMY_ORB_LIFE_SEC,
      damage: enemy.damage,
    });
  }

  private updateEnemyOrbs(sec: number): void {
    for (const orb of this.enemyOrbs) {
      orb.life -= sec;
      orb.sprite.x += orb.vx * sec;
      orb.sprite.y += orb.vy * sec;
      if (Math.hypot(orb.sprite.x - this.player.x, orb.sprite.y - this.player.y) < 22) {
        orb.life = 0;
        spawnPixelSparks(this, orb.sprite.x, orb.sprite.y, 0xd96b6b, 4, 18, 160, 3);
        this.damagePlayer(orb.damage);
      }
      if (orb.life <= 0) {
        orb.sprite.destroy();
      }
    }
    this.enemyOrbs = this.enemyOrbs.filter((o) => o.life > 0);
  }

  private triggerJuggernautBlast(x: number, y: number): void {
    const warnGfx = this.add.graphics({ x, y }).setDepth(4);
    warnGfx.lineStyle(2, 0xc97a2e, 0.9);
    warnGfx.strokeRect(-JUGGERNAUT_BLAST_RADIUS * 0.7, -JUGGERNAUT_BLAST_RADIUS * 0.7, JUGGERNAUT_BLAST_RADIUS * 1.4, JUGGERNAUT_BLAST_RADIUS * 1.4);
    spawnPixelRing(this, x, y, JUGGERNAUT_BLAST_RADIUS, 0xc97a2e, JUGGERNAUT_BLAST_DELAY_MS);

    this.time.delayedCall(JUGGERNAUT_BLAST_DELAY_MS, () => {
      warnGfx.destroy();
      if (this.transitioning || this.playerHP <= 0) return;
      spawnPixelRing(this, x, y, JUGGERNAUT_BLAST_RADIUS, 0xd96b6b, 220);
      spawnPixelSparks(this, x, y, 0xf0cc7a, 10, 56, 260, 4);
      if (Math.hypot(this.player.x - x, this.player.y - y) <= JUGGERNAUT_BLAST_RADIUS) {
        this.damagePlayer(18);
      }
      for (const e of [...this.enemies]) {
        if (!e.alive) continue;
        if (Math.hypot(e.sprite.x - x, e.sprite.y - y) <= JUGGERNAUT_BLAST_RADIUS) {
          this.damageEnemy(e, 35, '#f0cc7a');
          if (this.transitioning) break;
        }
      }
    });
  }

  private updateAltar(sec: number): void {
    if (!this.altar) {
      this.altarSpawnTimer -= sec;
      this.altarArrow.setVisible(false);
      if (this.altarSpawnTimer <= 0) {
        this.altarSpawnTimer = ALTAR_SPAWN_INTERVAL_SEC;
        this.spawnAltar();
      }
      return;
    }

    const { x, y } = this.altar;
    const dist = Math.hypot(x - this.player.x, y - this.player.y);
    if (dist <= ALTAR_ACTIVATE_RADIUS) {
      this.triggerAltar();
      return;
    }

    // Указатель направления к алтарю на краю экрана, когда он далеко
    const cam = this.cameras.main;
    const sx = x - cam.scrollX;
    const sy = y - cam.scrollY;
    const pad = 42;
    const { width, height } = this.scale;
    const onScreen = sx >= pad && sx <= width - pad && sy >= pad + 35 && sy <= height - pad;
    if (onScreen) {
      this.altarArrow.setVisible(false);
    } else {
      const ang = Math.atan2(y - this.player.y, x - this.player.x);
      const ax = Phaser.Math.Clamp(width / 2 + Math.cos(ang) * (width * 0.44), 60, width - 60);
      const ay = Phaser.Math.Clamp(height / 2 + Math.sin(ang) * (height * 0.40), 92, height - 48);
      const steps = Math.round(dist / 32);
      this.altarArrow.setPosition(ax, ay).setText(`АЛТАРЬ · ${steps} Ш.`).setVisible(true);
    }
  }

  private spawnAltar(): void {
    const ang = Math.random() * Math.PI * 2;
    const dist = Phaser.Math.Between(380, 520);
    const x = this.player.x + Math.cos(ang) * dist;
    const y = this.player.y + Math.sin(ang) * dist;

    const aura = this.add.graphics({ x, y }).setDepth(3);
    aura.lineStyle(2, PALETTE.gold, 0.75);
    aura.strokeRect(-32, -32, 64, 64);
    aura.fillStyle(PALETTE.sapphire, 0.14);
    aura.fillRect(-32, -32, 64, 64);

    const sprite = this.add.sprite(x, y, 'altar', 0).setDepth(7);
    sprite.play('altar-glow');
    this.altar = { sprite, aura, x, y };
    this.showAltarToast('ДРЕВНИЙ АЛТАРЬ ПОЯВИЛСЯ', 'Найдите алтарь по указателю на краю экрана', PALETTE.sapphireCss);
  }

  private triggerAltar(): void {
    if (!this.altar) return;
    const { x, y, sprite, aura } = this.altar;
    this.altar = null;
    this.altarArrow.setVisible(false);
    sprite.destroy();
    aura.destroy();

    sfx.seal();
    spawnPixelRing(this, x, y, 120, PALETTE.goldBright, 260);
    spawnPixelSparks(this, x, y, PALETTE.goldBright, 12, 60, 280, 4);

    // Высокий шанс засады (72% — враги появляются; 28% — алтарь срабатывает мирно)
    const ambushed = Math.random() < ALTAR_AMBUSH_CHANCE;
    if (ambushed) {
      const ambushCount = this.stage === 1 ? 4 : 6;
      const pool: EnemyType[] = this.stage === 1
        ? ['guard', 'scout', 'acolyte']
        : ['guard', 'scout', 'acolyte', 'juggernaut'];
      for (let i = 0; i < ambushCount && this.enemies.length < MAX_WAVE_ENEMIES; i++) {
        const a = (i * Math.PI * 2) / ambushCount + Math.random() * 0.3;
        const r = Phaser.Math.Between(165, 220);
        const pos = { x: x + Math.cos(a) * r, y: y + Math.sin(a) * r };
        const et = pool[Math.floor(Math.random() * pool.length)];
        this.spawnSingleEnemy(0.5, false, et, pos);
        spawnPixelSparks(this, pos.x, pos.y, PALETTE.crimsonBright, 5, 22, 200, 4);
      }
    }

    const ambushTag = ambushed ? ' · Засада!' : ' · Без засады';
    const outcomes = ['fury', 'wind', 'boss', 'purge', 'sacrifice', 'grace'] as const;
    const pick = outcomes[Math.floor(Math.random() * outcomes.length)];
    track('altar_activated', {
      run_id: this.runId,
      outcome: pick,
      ambushed,
      stage: this.stage,
      elapsed_sec: Math.round(this.runElapsedSec),
    });

    if (pick === 'fury') {
      this.rageBuffLeft = ALTAR_BUFF_DURATION_SEC;
      this.showAltarToast('АЛТАРЬ ЯРОСТИ' + ambushTag, '+60% урона и +25% скорости удара на 12 с', PALETTE.goldCss);
    } else if (pick === 'wind') {
      this.hasteBuffLeft = ALTAR_BUFF_DURATION_SEC;
      this.dashCooldown = 0;
      this.showAltarToast('АЛТАРЬ ВЕТРА' + ambushTag, '+40% скорости бега и быстрый рывок на 12 с', PALETTE.sapphireCss);
    } else if (pick === 'boss') {
      const bossAngle = Math.random() * Math.PI * 2;
      const bossPos = { x: x + Math.cos(bossAngle) * 180, y: y + Math.sin(bossAngle) * 180 };
      this.spawnSingleEnemy(0.8, false, 'juggernaut', bossPos, true);
      this.showAltarToast('ИСПЫТАНИЕ ХРАНИТЕЛЯ', 'Одолейте Хранителя алтаря за крупную награду!', PALETTE.crimsonCss);
    } else if (pick === 'purge') {
      spawnPixelRing(this, x, y, 240, PALETTE.sapphireBright, 300);
      for (const e of [...this.enemies]) {
        if (!e.alive) continue;
        if (Math.hypot(e.sprite.x - x, e.sprite.y - y) <= 240) {
          this.damageEnemy(e, 90, PALETTE.sapphireCss);
          if (this.transitioning) break;
        }
      }
      for (let i = 0; i < 5; i++) {
        this.spawnCrystal(x + (Math.random() - 0.5) * 70, y + (Math.random() - 0.5) * 70, 12);
      }
      this.showAltarToast('АЛТАРЬ ОЧИЩЕНИЯ' + ambushTag, 'Волна света + россыпь кристаллов опыта', PALETTE.sapphireCss);
    } else if (pick === 'sacrifice') {
      const cost = Math.max(0, Math.min(this.playerHP - 1, Math.round(this.playerHP * 0.15)));
      this.playerHP -= cost;
      this.playerMaxHP += 25;
      this.updateHpUI();
      this.addXP(this.nextLevelXP);
      this.showAltarToast('АЛТАРЬ КРОВИ' + ambushTag, `Жертва ${cost} HP -> +25 Макс. HP и новый уровень!`, PALETTE.crimsonCss);
    } else {
      this.healPlayer(40);
      spawnHealBurst(this, this.player.x, this.player.y, 40);
      this.shieldBuffLeft = ALTAR_SHIELD_DURATION_SEC;
      this.showAltarToast('АЛТАРЬ БЛАГОДАТИ' + ambushTag, '+40 HP и неуязвимость на 6 с', '#7cd182');
    }
  }

  private showAltarToast(titleText: string, subText: string, color: string): void {
    const { width } = this.scale;
    const toast = this.add.container(width / 2, 114).setScrollFactor(0).setDepth(75);
    const frame = createPixelPanel(this, 0, 0, 500, 52, PALETTE.panelDark, PALETTE.bronzeBorder, PALETTE.gold, 0.94);
    const title = this.add.text(0, -10, titleText, pixelTextStyle('13px', color)).setOrigin(0.5);
    const sub = this.add.text(0, 11, subText, pixelTextStyle('11px', PALETTE.parchmentMuted)).setOrigin(0.5);
    toast.add([frame, title, sub]);
    this.tweens.add({
      targets: toast,
      alpha: 0,
      y: 96,
      delay: 2400,
      duration: 450,
      onComplete: () => toast.destroy(),
    });
  }

  private updateBuffUI(): void {
    const parts: string[] = [];
    if (this.rageBuffLeft > 0) parts.push(`Ярость ${this.rageBuffLeft.toFixed(0)}с`);
    if (this.hasteBuffLeft > 0) parts.push(`Ветер ${this.hasteBuffLeft.toFixed(0)}с`);
    if (this.shieldBuffLeft > 0) parts.push(`Щит ${this.shieldBuffLeft.toFixed(0)}с`);
    this.buffText.setText(parts.join(' · '));
  }

  private placeSeal(): void {
    const x = this.player.x + (this.stage % 2 ? SEAL_OFFSET : -SEAL_OFFSET);
    const y = this.player.y;
    const runeGfx = this.add.graphics();
    runeGfx.fillStyle(PALETTE.sapphire, 0.09);
    runeGfx.fillCircle(0, 0, SEAL_RADIUS);
    runeGfx.lineStyle(2, PALETTE.sapphire, 0.85);
    runeGfx.strokeCircle(0, 0, SEAL_RADIUS);
    runeGfx.lineStyle(2, PALETTE.bronzeBorder, 0.75);
    runeGfx.strokeRect(-SEAL_RADIUS * 0.7, -SEAL_RADIUS * 0.7, SEAL_RADIUS * 1.4, SEAL_RADIUS * 1.4);
    runeGfx.fillStyle(0x1b4965, 0.8);
    runeGfx.fillRect(-SEAL_TRIGGER_RADIUS, -SEAL_TRIGGER_RADIUS, SEAL_TRIGGER_RADIUS * 2, SEAL_TRIGGER_RADIUS * 2);
    runeGfx.lineStyle(2, PALETTE.gold, 1);
    runeGfx.strokeRect(-SEAL_TRIGGER_RADIUS, -SEAL_TRIGGER_RADIUS, SEAL_TRIGGER_RADIUS * 2, SEAL_TRIGGER_RADIUS * 2);
    for (const [cx, cy] of [[-SEAL_TRIGGER_RADIUS, -SEAL_TRIGGER_RADIUS], [SEAL_TRIGGER_RADIUS, -SEAL_TRIGGER_RADIUS], [-SEAL_TRIGGER_RADIUS, SEAL_TRIGGER_RADIUS], [SEAL_TRIGGER_RADIUS, SEAL_TRIGGER_RADIUS]]) {
      runeGfx.fillStyle(PALETTE.goldBright, 1);
      runeGfx.fillRect(cx - 3, cy - 3, 6, 6);
    }
    const rune = this.add.text(0, 0, '✧', pixelTextStyle('28px', '#ecfeff')).setOrigin(0.5);
    const hint = this.add.text(0, SEAL_TRIGGER_RADIUS + 8, 'Замани врагов в круг\nи встань на печать', {
      ...pixelTextStyle('12px', '#cffafe'),
      align: 'center',
    }).setOrigin(0.5, 0);
    this.seal = this.add.container(x, y, [runeGfx, rune, hint]).setDepth(2);
  }

  private tryTriggerSeal(): void {
    const seal = this.seal;
    if (!seal || Math.hypot(this.player.x - seal.x, this.player.y - seal.y) > SEAL_TRIGGER_RADIUS) return;
    const { x, y } = seal;
    const targets = this.enemies.filter(enemy => enemy.alive &&
      Math.hypot(enemy.sprite.x - x, enemy.sprite.y - y) <= SEAL_RADIUS);
    if (!targets.length) return;

    this.seal = null;
    seal.destroy();
    sfx.seal();
    spawnPixelRing(this, x, y, SEAL_RADIUS, 0xa5f3fc, 280);
    spawnPixelSparks(this, x, y, 0x38bdf8, 12, 72, 280, 5);
    for (const enemy of targets) {
      const angle = Math.atan2(enemy.sprite.y - y, enemy.sprite.x - x);
      this.damageEnemy(
        enemy,
        SEAL_DAMAGE,
        '#a5f3fc',
        Math.cos(angle) * SEAL_KNOCKBACK,
        Math.sin(angle) * SEAL_KNOCKBACK,
      );
      if (this.transitioning) break;
    }
  }

  private killEnemy(enemy: Enemy): void {
    if (!enemy.alive || !enemy.sprite.active) return;
    enemy.alive = false;
    this.kills++;
    if (this.skills.harvest && ++this.harvestKills >= HARVEST_KILLS) {
      this.harvestKills = 0;
      const healAmt = this.skills.harvest * 3;
      this.healPlayer(healAmt);
      spawnHealBurst(this, this.player.x, this.player.y, healAmt);
      sfx.heal();
    }

    // Начисление очков за поверженного врага
    const killPoints = enemy.isAltarBoss
      ? 150
      : enemy.type === 'commander'
        ? 35
        : enemy.type === 'juggernaut'
          ? 25
          : enemy.type === 'scout' || enemy.type === 'acolyte'
            ? 15
            : 10;
    this.addScore(killPoints);

    // Выпадение кристаллов (из хранителя алтаря 5, из командира 3)
    const gemCount = enemy.isAltarBoss ? 5 : enemy.type === 'commander' ? 3 : 1;
    const gemXp = enemy.isAltarBoss || enemy.type === 'commander' ? 15 : enemy.type === 'juggernaut' ? 10 : 6;
    for (let i = 0; i < gemCount; i++) {
      const ox = enemy.sprite.x + (Math.random() - 0.5) * 28;
      const oy = enemy.sprite.y + (Math.random() - 0.5) * 28;
      this.spawnCrystal(ox, oy, gemXp);
    }

    if (enemy.isAltarBoss) {
      this.healPlayer(25);
      spawnHealBurst(this, this.player.x, this.player.y, 25);
      this.showAltarToast('ХРАНИТЕЛЬ ПОВЕРЖЕН!', '+150 очков, 5 крупных кристаллов и +25 HP', PALETTE.goldCss);
    }
    if (enemy.type === 'juggernaut' && !this.transitioning) {
      this.triggerJuggernautBlast(enemy.sprite.x, enemy.sprite.y);
    }

    enemy.hpBar.destroy();
    enemy.hpBarBg.destroy();
    this.playEnemyDeath(enemy);
    this.updateStatsUI();
    if (enemy === this.finalBoss && !this.transitioning && this.playerHP > 0) this.endGame(true);
  }

  private playEnemyDeath(enemy: Enemy): void {
    const { sprite, type } = enemy;
    if (!sprite.active) return;
    sprite.clearTint();
    sprite.setDepth(7);
    const deathMap: Record<EnemyType, string> = {
      guard: 'guard-death',
      ram: 'guard-death',
      commander: 'guard-death',
      scout: 'scout-death',
      flanker: 'scout-death',
      acolyte: 'acolyte-death',
      juggernaut: 'golem-death',
    };
    sprite.play(deathMap[type]);
    sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      if (sprite.scene) sprite.destroy();
    });
  }

  // ================================================================
  // КРИСТАЛЛЫ И ОПЫТ (XP)
  // ================================================================
  private spawnCrystal(x: number, y: number, xpValue: number): void {
    if (this.crystals.length >= MAX_LOOSE_CRYSTALS) {
      let nearest = this.crystals[0];
      for (const crystal of this.crystals) {
        if (Math.hypot(x - crystal.sprite.x, y - crystal.sprite.y) < Math.hypot(x - nearest.sprite.x, y - nearest.sprite.y)) nearest = crystal;
      }
      nearest.xpValue += xpValue;
      nearest.sprite.setScale(1.3);
      return;
    }
    const sprite = this.add.sprite(x, y, 'crystal', 0).setDepth(6);
    sprite.play('crystal-pulse');
    if (xpValue > 6) sprite.setScale(1.3);
    this.crystals.push({ sprite, x, y, xpValue, collected: false });
  }

  private updateCrystals(sec: number): void {
    let earnedXP = 0;
    const magnetRadius = BASE_MAGNET_RADIUS + this.skills.magnet * 65;

    for (const c of this.crystals) {
      if (c.collected) continue;

      const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, c.sprite.x, c.sprite.y);

      // Магнитное притягивание
      if (dist >= 32 && dist < magnetRadius) {
        const dx = this.player.x - c.sprite.x;
        const dy = this.player.y - c.sprite.y;
        const spd = 360 + (1 - dist / magnetRadius) * 250;
        c.sprite.x += (dx / dist) * spd * sec;
        c.sprite.y += (dy / dist) * spd * sec;
      }

      // Сбор
      if (dist < 32) {
        c.collected = true;
        spawnPixelSparks(this, c.sprite.x, c.sprite.y, 0x67e8f9, 3, 16, 150, 3);
        c.sprite.destroy();
        this.totalCrystals++;
        earnedXP += c.xpValue;

      }
    }
    this.crystals = this.crystals.filter((c) => !c.collected);
    if (earnedXP > 0) {
      const now = this.time.now;
      this.pickupStreak = now - this.lastPickupTime < 800 ? this.pickupStreak + 1 : 0;
      this.lastPickupTime = now;
      sfx.pickup(this.pickupStreak);
      this.addXP(earnedXP);
      this.tweens.killTweensOf(this.pickupText);
      this.pickupText.setText(`+${earnedXP} XP`).setPosition(this.player.x, this.player.y - 28).setAlpha(1);
      this.tweens.add({
        targets: this.pickupText, y: this.pickupText.y - 26, alpha: 0,
        duration: 600, ease: 'Cubic.easeOut',
      });
    }
  }

  private addXP(amount: number): void {
    this.currentXP += amount;
    this.addScore(amount); // Сбор кристаллов также приносит очки

    this.claimLevels();
  }

  private claimLevels(): void {
    while (!this.isLevelingUp && this.currentXP >= this.nextLevelXP) {
      this.currentXP -= this.nextLevelXP;
      this.playerLevel++;
      this.nextLevelXP = Math.min(MAX_LEVEL_COST, Math.floor(this.nextLevelXP * 1.35));
      this.triggerLevelUp();
    }
    this.updateXpUI();
  }

  // ================================================================
  // МЕНЮ ПРОКАЧКИ НАВЫКОВ (LEVEL UP MODAL)
  // ================================================================
  private triggerLevelUp(): void {
    if (this.isLevelingUp) return;
    const offeredSkills = this.getRandomSkills(3);
    if (!offeredSkills.length) {
      this.healPlayer(10);
      return;
    }
    this.touch.reset();
    this.isLevelingUp = true;
    this.time.paused = true;
    this.anims.pauseAll();
    sfx.levelUp();
    const { width, height } = this.scale;

    // Контейнер поверх экрана
    this.upgradeModalContainer = this.add.container(0, 0).setScrollFactor(0).setDepth(100);

    // Полупрозрачный тёмный фон
    const bg = this.add.rectangle(width / 2, height / 2, width, height, 0x050814, 0.82)
      .setScrollFactor(0).setInteractive(); // блокирует клики под меню
    this.upgradeModalContainer.add(bg);

    // Золотой заголовок и разделитель
    const title = this.add.text(width / 2, height * 0.14, `УРОВЕНЬ ${this.playerLevel}`, pixelTextStyle('34px', PALETTE.goldCss, PALETTE.goldStrokeCss, 5)).setOrigin(0.5);
    this.upgradeModalContainer.add(title);

    const subtitle = this.add.text(width / 2, height * 0.22, 'Выберите божественный дар для усиления', pixelTextStyle('15px', PALETTE.parchment)).setOrigin(0.5);
    const titleDivider = createOrnamentDivider(this, width / 2, height * 0.27, 460);
    this.upgradeModalContainer.add([subtitle, titleDivider]);


    // Отрисовка 3 карточек выбора
    const cardW = 244;
    const cardH = 264;
    const spacing = 30;
    const startX = width / 2 - (cardW * 3 + spacing * 2) / 2 + cardW / 2;

    offeredSkills.forEach((skill, idx) => {
      const cx = startX + idx * (cardW + spacing);
      const cy = height * 0.57;
      const curLvl = this.skills[skill.id];
      const nextLvl = curLvl + 1;

      // Средневековая ковано-бронзовая карточка дара + зона клика
      const cardFrame = createPixelPanel(this, cx, cy, cardW, cardH, PALETTE.panelInner, PALETTE.bronzeBorder, PALETTE.gold, 0.97);
      const cardHit = this.add.rectangle(cx, cy, cardW, cardH, 0x000000, 0)
        .setScrollFactor(0).setInteractive({ useHandCursor: true });

      // Наведение на карточку
      cardHit.on('pointerover', () => {
        drawPixelFrame(cardFrame, cx, cy, cardW, cardH, PALETTE.panelHover, PALETTE.gold, PALETTE.goldBright, 0.99);
      });
      cardHit.on('pointerout', () => {
        drawPixelFrame(cardFrame, cx, cy, cardW, cardH, PALETTE.panelInner, PALETTE.bronzeBorder, PALETTE.gold, 0.97);
      });
      cardHit.on('pointerdown', () => {
        cleanup();
        this.selectUpgrade(skill.id);
      });

      // Пиксельная иконка дара и номер выбора
      const keyBadge = this.add.text(cx - 82, cy - 86, `[${idx + 1}]`, pixelTextStyle('16px', PALETTE.goldCss)).setOrigin(0.5);
      const iconSprite = this.add.sprite(cx, cy - 86, 'skill_icons', skill.iconFrame).setScale(1.65);

      // Название навыка
      const skillName = this.add.text(cx, cy - 42, skill.name, {
        ...pixelTextStyle('16px', PALETTE.parchment),
        align: 'center',
        wordWrap: { width: cardW - 22 },
      }).setOrigin(0.5);

      // Уровень и орнаментальный разделитель карточки
      const lvlText = this.add.text(cx, cy - 14, curLvl === 0 ? 'НОВЫЙ ДАР' : `Уровень: ${curLvl} -> ${nextLvl}`, pixelTextStyle('12px', PALETTE.sapphireCss)).setOrigin(0.5);
      const cardDivider = createOrnamentDivider(this, cx, cy + 4, cardW - 44, PALETTE.bronzeMuted, PALETTE.gold);

      // Описание эффекта
      const desc = this.add.text(cx, cy + 52, skill.getDescription(nextLvl), {
        ...pixelTextStyle('12px', PALETTE.parchmentMuted),
        align: 'center',
        wordWrap: { width: cardW - 28 },
        lineSpacing: 5,
      }).setOrigin(0.5);

      this.upgradeModalContainer?.add([cardFrame, cardHit, keyBadge, iconSprite, skillName, lvlText, cardDivider, desc]);
    });

    // Клавиши 1, 2, 3 для быстрого выбора с гарантированным снятием обработчика
    const onKey = (event: KeyboardEvent) => {
      if (!this.isLevelingUp) return;
      if ((event.code === 'Digit1' || event.key === '1') && offeredSkills[0]) {
        cleanup();
        this.selectUpgrade(offeredSkills[0].id);
      } else if ((event.code === 'Digit2' || event.key === '2') && offeredSkills[1]) {
        cleanup();
        this.selectUpgrade(offeredSkills[1].id);
      } else if ((event.code === 'Digit3' || event.key === '3') && offeredSkills[2]) {
        cleanup();
        this.selectUpgrade(offeredSkills[2].id);
      }
    };

    const cleanup = () => {
      window.removeEventListener('keydown', onKey);
      this.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    };

    window.addEventListener('keydown', onKey);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
  }

  private selectUpgrade(skillId: string): void {
    this.skills[skillId] = (this.skills[skillId] || 0) + 1;
    track('upgrade_selected', {
      run_id: this.runId,
      skill_id: skillId,
      level: this.skills[skillId],
      player_level: this.playerLevel,
      stage: this.stage,
    });

    // Применение пассивных характеристик
    if (skillId === 'boots') {
      this.playerSpeed = BASE_PLAYER_SPEED * (1 + this.skills.boots * 0.15);
    } else if (skillId === 'heart') {
      this.playerMaxHP = BASE_PLAYER_MAX_HP + this.skills.heart * 25;
      this.healPlayer(25);
    }

    // Закрываем модальное окно
    this.upgradeModalContainer?.destroy();
    this.upgradeModalContainer = null;
    this.isLevelingUp = false;
    this.time.paused = this.isPaused;
    if (!this.isPaused) this.anims.resumeAll();
    this.updateHpUI();
    this.claimLevels();
  }

  private getRandomSkills(count: number): SkillDef[] {
    const allSkills: SkillDef[] = [
      { id: 'dash', name: 'Прорыв', iconFrame: 0, maxLevel: 3,
        getDescription: lvl => `Ручной удар: рывок сквозь врагов. Урон по пути: ${lvl * DASH_DAMAGE_PER_LEVEL}. Заряд за ${DASH_COOLDOWN_SEC} с.` },
      { id: 'trail', name: 'Пламенный след', iconFrame: 1, maxLevel: 3,
        getDescription: lvl => `Каждые ${TRAIL_STEP} пикс. бега оставляет очаг огня (${lvl * TRAIL_DAMAGE_PER_LEVEL} урона + горение).` },
      { id: 'frost', name: 'Ледяная грань', iconFrame: 2, maxLevel: 3,
        getDescription: lvl => `Меч замедляет поражённых врагов на 45% на ${lvl} с.` },
      { id: 'harvest', name: 'Жатва', iconFrame: 3, maxLevel: 3,
        getDescription: lvl => `Каждый шестой поверженный враг возвращает ${3 * lvl} HP.` },
      {
        id: 'sword',
        name: 'Священный Меч',
        iconFrame: 4,
        maxLevel: 5,
        getDescription: () => `+15 к урону меча\n+10% к радиусу\nАвто-удар чаще`,
      },
      {
        id: 'orbs',
        name: 'Орбитальные Сферы',
        iconFrame: 5,
        maxLevel: 4,
        getDescription: () => `+1 сияющая сфера вокруг Принца\nНаносит урон при касании`,
      },
      {
        id: 'aura',
        name: 'Аура Света',
        iconFrame: 6,
        maxLevel: 4,
        getDescription: () => `Пиксельное руническое кольцо вокруг героя\nУрон врагам в радиусе`,
      },
      {
        id: 'smite',
        name: 'Кара Небес',
        iconFrame: 7,
        maxLevel: 4,
        getDescription: () => `Удары молнии из небес по врагам\nОгромный урон по площади`,
      },
      {
        id: 'boots',
        name: 'Крылья Свободы',
        iconFrame: 8,
        maxLevel: 4,
        getDescription: () => `+15% к скорости бега Принца\nЛегче уводить орду`,
      },
      {
        id: 'heart',
        name: 'Сердце Смертного',
        iconFrame: 9,
        maxLevel: 4,
        getDescription: () => `+25 к максимальному здоровью\n+Пассивная регенерация HP`,
      },
      {
        id: 'magnet',
        name: 'Магнит Света',
        iconFrame: 10,
        maxLevel: 3,
        getDescription: () => `+65% к радиусу притягивания кристаллов опыта`,
      },
      {
        id: 'daggers',
        name: 'Рунические Кинжалы',
        iconFrame: 11,
        maxLevel: 4,
        getDescription: lvl => `Метает ${1 + lvl} пробивных клинков в ближайших врагов`,
      },
      {
        id: 'parry',
        name: 'Отражающий Щит',
        iconFrame: 12,
        maxLevel: 3,
        getDescription: lvl => `Блок в момент удара (0.35 с): 0 урона, волна на ${45 * lvl} и удар x1.75`,
      },
      {
        id: 'chains',
        name: 'Цепь Душ',
        iconFrame: 13,
        maxLevel: 3,
        getDescription: lvl => `Разряд цепи по ${2 + lvl} врагам подряд (${32 + lvl * 18} урона)`,
      },
    ];

    // Фильтруем те, которые ещё не достигли максимального уровня
    const available = allSkills.filter((s) => (this.skills[s.id] || 0) < s.maxLevel);
    if (this.playerLevel === 2) {
      const other = available.filter(skill => skill.id !== 'dash' && skill.id !== 'trail');
      Phaser.Utils.Array.Shuffle(other);
      return [...allSkills.slice(0, 2), ...other].slice(0, count);
    }
    Phaser.Utils.Array.Shuffle(available);
    return available.slice(0, count);
  }

  // ================================================================
  // СИСТЕМА ПАУЗЫ (PAUSE SYSTEM)
  // ================================================================
  public togglePause(): void {
    // Нельзя ставить на паузу во время выбора навыка, смерти или перехода зала
    if (this.isLevelingUp || this.playerHP <= 0 || this.transitioning) {
      return;
    }

    if (this.isPaused) {
      this.resumeGame();
    } else {
      this.pauseGame();
    }
  }

  private pauseGame(): void {
    if (this.isPaused) return;
    this.touch.reset();
    this.isPaused = true;
    this.time.paused = true;
    this.anims.pauseAll();
    this.pauseStartTime = performance.now();

    const { width, height } = this.scale;

    // Контейнер поверх всех игровых элементов (глубина 150)
    this.pauseModalContainer = this.add.container(0, 0).setScrollFactor(0).setDepth(150);

    // 1. Полупрозрачное тёмное полотно на весь экран (блокирует клики сквозь меню)
    const backdrop = this.add.rectangle(width / 2, height / 2, width, height, PALETTE.bgDeep, 0.84)
      .setScrollFactor(0).setInteractive();
    this.pauseModalContainer.add(backdrop);

    // 2. Центральная панель
    const cardW = 610;
    const cardH = 600;
    const card = createPixelPanel(this, width / 2, height / 2, cardW, cardH, PALETTE.panelDark, PALETTE.bronzeBorder, PALETTE.gold, 0.98);
    this.pauseModalContainer.add(card);

    // 3. Заголовок
    const title = this.add.text(width / 2 - 74, height / 2 - 255, 'ИГРА НА ПАУЗЕ', pixelTextStyle('26px', PALETTE.goldCss, PALETTE.goldStrokeCss, 4)).setOrigin(0.5);
    this.pauseModalContainer.add(title);

    const sub = this.add.text(width / 2, height / 2 - 218, 'Мир заморожен: враги, атаки и таймеры остановлены', pixelTextStyle('12px', PALETTE.parchmentMuted)).setOrigin(0.5);
    const pauseDivider = createOrnamentDivider(this, width / 2, height / 2 - 196, cardW - 48, PALETTE.bronzeMuted, PALETTE.gold);
    this.pauseModalContainer.add([sub, pauseDivider]);

    // 4. Сводка текущего забега
    const statsBox = createPixelPanel(this, width / 2, height / 2 - 150, cardW - 48, 64, PALETTE.panelInner, PALETTE.bronzeMuted, PALETTE.gold, 0.96);
    this.pauseModalContainer.add(statsBox);

    const timeFormatted = this.formatClock(this.stageTimer);

    const statsInfo = this.add.text(
      width / 2,
      height / 2 - 150,
      `Фаза: ${this.stage}/${TOTAL_STAGES}  ·  Время: ${timeFormatted}  ·  HP: ${this.playerHP}/${this.playerMaxHP}\n` +
      `Уровень: ${this.playerLevel}  ·  Осколки: ${this.totalCrystals}  ·  Враги: ${this.kills}  ·  Счёт: ${this.score}`,
      {
        ...pixelTextStyle('12px', PALETTE.parchment),
        align: 'center',
        lineSpacing: 6,
      }
    ).setOrigin(0.5);
    this.pauseModalContainer.add(statsInfo);

    // 5. Текущие дары и улучшения (Билд)
    const skillsLabel = this.add.text(width / 2 - (cardW - 48) / 2, height / 2 - 98, 'Изученные божественные дары:', pixelTextStyle('13px', PALETTE.goldCss)).setOrigin(0, 0.5);
    this.pauseModalContainer.add(skillsLabel);

    const skillsBox = createPixelPanel(this, width / 2, height / 2 - 28, cardW - 48, 105, PALETTE.panelInner, PALETTE.bronzeMuted, PALETTE.gold, 0.96);
    this.pauseModalContainer.add(skillsBox);

    const skillsText = this.add.text(
      width / 2 - (cardW - 72) / 2,
      height / 2 - 67,
      this.getActiveSkillsList(),
      {
        ...pixelTextStyle('12px', PALETTE.parchment),
        lineSpacing: 6,
      }
    );
    this.pauseModalContainer.add(skillsText);

    this.addBalanceControls(this.pauseModalContainer, width / 2 - 264, height / 2 + 42);

    // Переключатель звука
    const soundLabel = () => (sfx.muted ? 'ЗВУК: ВЫКЛ' : 'ЗВУК: ВКЛ');
    const soundPanel = createPixelPanel(this, width / 2 + 210, height / 2 - 255, 134, 28, PALETTE.panelInner, PALETTE.bronzeBorder, PALETTE.gold, 0.96);
    const soundBtn = this.add.text(width / 2 + 210, height / 2 - 255, soundLabel(), pixelTextStyle('12px', PALETTE.parchment))
      .setOrigin(0.5);
    const soundHit = this.add.rectangle(width / 2 + 210, height / 2 - 255, 134, 34, 0, 0)
      .setScrollFactor(0).setInteractive({ useHandCursor: true });
    const refreshSound = () => {
      soundBtn.setText(soundLabel());
      soundBtn.setColor(sfx.muted ? PALETTE.parchmentMuted : PALETTE.parchment);
    };
    refreshSound();
    sfx.addEventListener('change', refreshSound);
    soundBtn.once('destroy', () => sfx.removeEventListener('change', refreshSound));
    soundHit.on('pointerdown', () => sfx.toggleMute());
    this.pauseModalContainer.add([soundPanel, soundBtn, soundHit]);

    // 6. Большая кнопка "ПРОДОЛЖИТЬ"
    const btnW = 310;
    const btnH = 44;
    const btnY = height / 2 + 246;

    const resumeBtnFrame = createPixelPanel(this, width / 2, btnY, btnW, btnH, 0x264d2c, 0x5ca163, PALETTE.goldBright, 0.98);
    const resumeBtnBg = this.add.rectangle(width / 2, btnY, btnW, btnH, 0x000000, 0)
      .setScrollFactor(0).setInteractive({ useHandCursor: true });

    const resumeBtnText = this.add.text(width / 2, btnY, 'ПРОДОЛЖИТЬ (ESC / P)', pixelTextStyle('14px', PALETTE.parchment, '#102614', 3)).setOrigin(0.5);

    resumeBtnBg.on('pointerover', () => {
      drawPixelFrame(resumeBtnFrame, width / 2, btnY, btnW, btnH, 0x33633a, PALETTE.gold, PALETTE.goldBright, 1);
      resumeBtnText.setColor(PALETTE.goldCss);
    });

    resumeBtnBg.on('pointerout', () => {
      drawPixelFrame(resumeBtnFrame, width / 2, btnY, btnW, btnH, 0x264d2c, 0x5ca163, PALETTE.goldBright, 0.98);
      resumeBtnText.setColor(PALETTE.parchment);
    });

    resumeBtnBg.on('pointerdown', () => {
      this.resumeGame();
    });

    // Подсказка под кнопкой и уведомление о телеметрии
    const bottomHint = this.add.text(
      width / 2,
      height / 2 + 281,
      'ESC / P — возврат  ·  Собирается анонимная игровая статистика (без личных данных)',
      pixelTextStyle('10px', PALETTE.parchmentDim),
    ).setOrigin(0.5);

    this.pauseModalContainer.add([resumeBtnFrame, resumeBtnBg, resumeBtnText, bottomHint]);
  }

  private addBalanceControls(container: Phaser.GameObjects.Container, x: number, y: number): void {
    const style = pixelTextStyle('13px', PALETTE.parchment);
    container.add(this.add.text(x, y, 'Настройки сложности', pixelTextStyle('14px', PALETTE.goldCss)));
    const rows = [
      { key: 'guardBaseSpeed', label: 'Скорость новых стражей, пикс/с', min: 25, max: 200, step: 5 },
      { key: 'baseSpawnIntervalMs', label: 'Базовый интервал волн, мс', min: 250, max: 1500, step: 50 },
      { key: 'stage2Score', label: 'Очки для второй фазы', min: 60, max: 600, step: 20 },
    ] as const;

    rows.forEach(({ key, label, min, max, step }, index) => {
      const rowY = y + 32 + index * 40;
      const value = this.add.text(x + 446, rowY, String(BALANCE[key]), style).setOrigin(0.5, 0);
      container.add([this.add.text(x, rowY, label, style), value]);
      for (const direction of [-1, 1]) {
        const bx = x + 446 + direction * 58;
        const btnBox = createPixelPanel(this, bx, rowY + 9, 32, 24, PALETTE.panelInner, PALETTE.bronzeBorder, PALETTE.gold, 0.96);
        const button = this.add.text(bx, rowY + 9, direction < 0 ? '−' : '+', pixelTextStyle('14px', PALETTE.parchment))
          .setOrigin(0.5).setScrollFactor(0).setInteractive({ useHandCursor: true });
        button.on('pointerdown', () => {
          BALANCE[key] = Phaser.Math.Clamp(BALANCE[key] + direction * step, min, max);
          value.setText(String(BALANCE[key]));
          this.updateTargetUI();
        });
        container.add([btnBox, button]);
      }
    });
  }

  private resumeGame(): void {
    if (!this.isPaused) return;

    // Рассчитываем длительность паузы
    const pausedDuration = Math.max(0, performance.now() - this.pauseStartTime);

    // Сдвигаем временные метки кулдаунов оружия и урона, чтобы предотвратить мгновенный шквал атак
    this.lastSwordTime += pausedDuration;
    this.lastAuraTick += pausedDuration;
    this.lastSmiteTime += pausedDuration;
    this.lastDaggerTime += pausedDuration;
    this.lastChainTime += pausedDuration;
    this.lastDamageTime += pausedDuration;

    for (const enemy of this.enemies) {
      enemy.lastHitTime += pausedDuration;
      enemy.lastOrbHitTime += pausedDuration;
    }

    // Закрываем модальное окно паузы
    if (this.pauseModalContainer) {
      this.pauseModalContainer.destroy();
      this.pauseModalContainer = null;
    }

    this.isPaused = false;
    this.time.paused = this.isLevelingUp;
    if (!this.isLevelingUp) this.anims.resumeAll();
    this.checkStageProgress();
  }

  private getActiveSkillsList(): string {
    const skillNames: Record<string, string> = {
      frost: 'Ледяная грань', harvest: 'Жатва',
      dash: 'Прорыв', trail: 'Пламенный след',
      sword: 'Священный Меч',
      orbs: 'Сферы Света',
      aura: 'Аура Света',
      smite: 'Кара Небес',
      boots: 'Крылья Свободы',
      heart: 'Сердце Смертного',
      magnet: 'Магнит Света',
      daggers: 'Рунические Кинжалы',
      parry: 'Отражающий Щит',
      chains: 'Цепь Душ',
    };

    const entries = Object.entries(this.skills)
      .filter(([_, lvl]) => lvl > 0)
      .map(([id, lvl]) => `${skillNames[id] || id}: ур. ${lvl}`);

    if (entries.length === 0) {
      return 'Пока нет полученных улучшений.';
    }

    const lines: string[] = [];
    for (let i = 0; i < entries.length; i += 2) {
      if (entries[i + 1]) {
        lines.push(`${entries[i].padEnd(28)}  |   ${entries[i + 1]}`);
      } else {
        lines.push(entries[i]);
      }
    }
    return lines.join('\n');
  }

  // ================================================================
  // ТАЙМЕР ЗАЛА И ПЕРЕХОДЫ
  // ================================================================
  private tickSecond(): void {
    if (this.isPaused || this.isLevelingUp || this.playerHP <= 0 || this.transitioning) return;

    if (this.finalBoss) return;
    this.stageTimer = Math.max(0, this.stageTimer - 1);
    this.timerText.setText(this.formatClock(this.stageTimer));

    if (this.stageTimer === 0 && this.stage > 1) {
      this.advanceStage('time');
    } else if (this.stage > 1 && this.stageTimer <= SCORE_GATE_REMAINING_SEC) {
      this.checkStageProgress();
    }
  }

  private addScore(points: number): void {
    this.score += points;
    this.updateStatsUI();
    this.updateTargetUI();
    this.checkStageProgress();
  }

  private checkStageProgress(): void {
    if (this.transitioning || this.isLevelingUp || this.playerHP <= 0) return;

    if (this.stage === 1 && this.score >= BALANCE.stage2Score) {
      this.advanceStage('score');
    } else if (this.stage === 2 && this.stageTimer <= SCORE_GATE_REMAINING_SEC && this.score >= STAGE_2_TARGET_SCORE) {
      this.advanceStage('score');
    } else if (this.stage === 3 && this.stageTimer <= SCORE_GATE_REMAINING_SEC && this.score >= STAGE_3_TARGET_SCORE) {
      this.advanceStage('score');
    }
  }

  private advanceStage(reason: 'score' | 'time'): void {
    if (this.transitioning) return;
    if (this.stage === TOTAL_STAGES) {
      if (!this.finalBoss) {
        this.finalBoss = this.spawnSingleEnemy(1, true);
        this.timerText.setText('БОСС: МАРШАЛ');
        this.updateTargetUI();
      }
      return;
    }
    this.touch.reset();
    this.transitioning = true;
    this.telegraphGfx.clear();
    sfx.stageClear();

    if (this.stage === 1 && !this.phase2Tracked) {
      this.phase2Tracked = true;
      track('phase_2_reached', {
        run_id: this.runId,
        score: this.score,
        elapsed_sec: Math.round(this.runElapsedSec),
        reason,
      });
    } else if (this.stage === 2 && !this.phase3Tracked) {
      this.phase3Tracked = true;
      track('phase_3_reached', {
        run_id: this.runId,
        score: this.score,
        elapsed_sec: Math.round(this.runElapsedSec),
        reason,
      });
    }
    this.seal?.destroy();
    this.seal = null;

    for (const patch of this.firePatches) patch.sprite.destroy();
    this.firePatches = [];
    for (const d of this.daggersList) d.sprite.destroy();
    this.daggersList = [];
    for (const o of this.enemyOrbs) o.sprite.destroy();
    this.enemyOrbs = [];
    if (this.altar) {
      this.altar.sprite.destroy();
      this.altar.aura.destroy();
      this.altar = null;
      this.altarArrow.setVisible(false);
    }
    this.altarSpawnTimer = ALTAR_SPAWN_FIRST_SEC;

    // Уничтожаем всех врагов волны и превращаем их в опыт
    for (const e of this.enemies) {
      if (e.alive) {
        this.spawnCrystal(e.sprite.x, e.sprite.y, 10);
        e.hpBar.destroy();
        e.hpBarBg.destroy();
        e.sprite.destroy();
      }
    }
    this.enemies = [];

    const { width, height } = this.scale;
    const nextStage = this.stage + 1;
    const reasonText = reason === 'score'
      ? `ЦЕЛЬ ДОСТИГНУТА (${this.score} ОЧ.)`
      : 'ВРЕМЯ ВЫДЕРЖАНО';

    // Вспышка и тряска камеры при победе в фазе
    this.cameras.main.flash(350, 255, 255, 255);
    this.cameras.main.shake(200, 0.008);

    const banner = this.add.container(width / 2, height / 2).setScrollFactor(0).setDepth(85);
    const bg = createPixelPanel(this, 0, 0, 720, 104, 0x1a2e1d, 0x5ca163, PALETTE.gold, 0.97);

    const txt = this.add.text(0, -18, `ФАЗА ${this.stage} ПРОЙДЕНА`, pixelTextStyle('28px', PALETTE.goldCss, '#102614', 4)).setOrigin(0.5);

    const sub = this.add.text(0, 22, `${reasonText}  ·  Переход к Фазе ${nextStage}...`, pixelTextStyle('14px', PALETTE.parchment, '#102614', 3)).setOrigin(0.5);

    banner.add([bg, txt, sub]);

    this.time.delayedCall(1600, () => {
      banner.destroy();
      this.stage++;
      this.stageTimer = WAVE_DURATION_SEC;
      this.timerText.setText(this.formatClock(WAVE_DURATION_SEC));
      this.updateStageUI();
      this.updateTargetUI();

      // Полное восстановление HP при переходе
      this.playerHP = this.playerMaxHP;
      this.updateHpUI();

      // Запуск визуального анонса новой фазы
      this.placeSeal();
      this.showPhaseStartBanner(this.stage);

      this.transitioning = false;
    });
  }

  private showPhaseStartBanner(stageNum: number): void {
    const { width, height } = this.scale;
    const info = STAGES_INFO[stageNum] || STAGES_INFO[1];

    // Применяем цветовую палитру к бесконечному полу арены
    this.floorTile.setTint(info.floorTint);

    // Эффект вспышки камеры при смене фазы
    if (stageNum > 1) {
      this.cameras.main.flash(450, 255, 255, 255);
      this.cameras.main.shake(250, 0.009);
    }

    // Контейнер баннера новой фазы
    const banner = this.add.container(width / 2, height * 0.38).setScrollFactor(0).setDepth(80);
    const borderCol = Phaser.Display.Color.HexStringToColor(info.color).color;
    const bg = createPixelPanel(this, 0, 0, 740, 96, PALETTE.panelDark, borderCol, PALETTE.gold, 0.95);

    const title = this.add.text(0, -18, info.name, pixelTextStyle('24px', info.color, info.stroke, 4)).setOrigin(0.5);

    const sub = this.add.text(0, 20, info.subtitle, {
      ...pixelTextStyle('12px', PALETTE.parchment),
      align: 'center',
    }).setOrigin(0.5);

    banner.add([bg, title, sub]);

    banner.setScale(0.85);
    banner.setAlpha(0);

    this.tweens.add({
      targets: banner,
      scaleX: 1,
      scaleY: 1,
      alpha: 1,
      duration: 250,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.tweens.add({
          targets: banner,
          alpha: 0,
          y: height * 0.32,
          delay: 2400,
          duration: 450,
          onComplete: () => {
            banner.destroy();
          },
        });
      },
    });
  }

  private damagePlayer(rawDmg: number): void {
    if (this.shieldBuffLeft > 0) return;
    const now = this.time.now;
    if (now - this.lastDamageTime < 500) return;
    this.lastDamageTime = now;

    // Активное парирование при наличии дара «Отражающий Щит»
    if (this.skills.parry > 0 && this.parryWindowLeft > 0) {
      this.parryWindowLeft = 0;
      this.parryEmpowerLeft = PARRY_EMPOWER_SEC;
      sfx.parry();
      spawnPixelRing(this, this.player.x, this.player.y, PARRY_RADIUS, PALETTE.goldBright, 240);
      spawnPixelSparks(this, this.player.x, this.player.y, PALETTE.goldBright, 10, 56, 240, 4);
      const parryDmg = 45 * this.skills.parry;
      for (const enemy of [...this.enemies]) {
        if (!enemy.alive) continue;
        const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, enemy.sprite.x, enemy.sprite.y);
        if (dist <= PARRY_RADIUS) {
          const ang = Math.atan2(enemy.sprite.y - this.player.y, enemy.sprite.x - this.player.x);
          this.damageEnemy(enemy, parryDmg, PALETTE.goldCss, Math.cos(ang) * 90, Math.sin(ang) * 90);
          if (this.transitioning) break;
        }
      }
      return;
    }

    const dmg = this.isBlocking ? Math.max(1, Math.round(rawDmg * 0.3)) : rawDmg;
    this.playerHP = Math.max(0, this.playerHP - dmg);
    sfx.hurt();

    this.player.setTint(this.isBlocking ? PALETTE.sapphire : PALETTE.crimson);
    this.time.delayedCall(120, () => {
      if (this.player) this.player.clearTint();
    });

    if (!this.isBlocking) {
      this.cameras.main.shake(140, 0.009);
    }

    this.updateHpUI();

    if (this.playerHP <= 0) {
      this.endGame(false);
    }
  }

  private healPlayer(amount: number): void {
    this.playerHP = Math.min(this.playerMaxHP, this.playerHP + amount);
    this.updateHpUI();
  }

  private endGame(victory: boolean): void {
    this.touch.reset();
    this.transitioning = true;
    const durationSec = Math.round(this.runElapsedSec);
    if (!this.gameOverTracked) {
      this.gameOverTracked = true;
      track('game_over', {
        run_id: this.runId,
        outcome: victory ? 'victory' : 'defeat',
        stage: this.stage,
        score: this.score,
        kills: this.kills,
        crystals: this.totalCrystals,
        level: this.playerLevel,
        duration_sec: durationSec,
      });
    }
    if (!victory && this.player.active) {
      this.player.clearTint();
      this.player.play('player-death');
    }
    const data: GameOverData = {
      roomsCleared: victory ? this.stage : this.stage - 1,
      kills: this.kills,
      victory,
      level: this.playerLevel,
      crystals: this.totalCrystals,
      score: this.score,
      runId: this.runId,
      durationSec,
    };
    this.time.delayedCall(700, () => {
      this.scene.start('GameOverScene', data);
    });
  }

  // ================================================================
  // ЗАФИКСИРОВАННЫЙ СРЕДНЕВЕКОВЫЙ ПИКСЕЛЬНЫЙ ИНТЕРФЕЙС (setScrollFactor(0))
  // ================================================================
  private buildFixedUI(width: number, height: number): void {
    // 1. Верхняя руническая шкала Опыта (XP) через весь экран
    this.add.rectangle(width / 2, 8, width, 16, PALETTE.bgDeep).setScrollFactor(0).setDepth(40);
    this.xpFill = this.add.rectangle(0, 8, 0, 10, PALETTE.sapphire)
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(41);
    const xpGrid = this.add.graphics().setScrollFactor(0).setDepth(42);
    xpGrid.lineStyle(1, PALETTE.bgDeep, 0.7);
    for (let i = 1; i < 10; i++) {
      const tx = Math.round((width * i) / 10);
      xpGrid.lineBetween(tx, 2, tx, 14);
    }
    xpGrid.lineStyle(2, PALETTE.bronzeMuted, 1);
    xpGrid.lineBetween(0, 15, width, 15);
    this.xpText = this.add.text(width / 2, 8, 'УР. 1 — 0%', pixelTextStyle('11px', PALETTE.parchment)).setOrigin(0.5).setScrollFactor(0).setDepth(43);

    // 2. Шкала здоровья в ковано-бронзовой рамке (левый верхний угол)
    createPixelPanel(this, 108, 41, 192, 26, PALETTE.panelDark, PALETTE.bronzeBorder, PALETTE.crimson, 0.96)
      .setScrollFactor(0).setDepth(40);
    this.hpFill = this.add.rectangle(16, 41, 184, 16, PALETTE.emerald)
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(41);
    const hpGrid = this.add.graphics().setScrollFactor(0).setDepth(42);
    hpGrid.lineStyle(1, PALETTE.bgDeep, 0.6);
    for (let i = 1; i < 5; i++) {
      const gx = Math.round(16 + (184 * i) / 5);
      hpGrid.lineBetween(gx, 33, gx, 49);
    }
    this.hpText = this.add.text(108, 41, 'HP 100/100', pixelTextStyle('12px', PALETTE.parchment))
      .setOrigin(0.5).setScrollFactor(0).setDepth(43);

    // 3. Центральная средневековая табличка (таймер, фаза, цель)
    createPixelPanel(this, width / 2, 50, 340, 62, PALETTE.panelDark, PALETTE.bronzeBorder, PALETTE.gold, 0.92)
      .setScrollFactor(0).setDepth(39);

    this.timerText = this.add.text(width / 2, 23, this.formatClock(INTRO_RAMP_SEC), pixelTextStyle('18px', PALETTE.goldCss, PALETTE.goldStrokeCss, 3))
      .setOrigin(0.5, 0).setScrollFactor(0).setDepth(40);

    this.stageText = this.add.text(width / 2, 44, 'ФАЗА 1/3 · ПРОБУЖДЕНИЕ', pixelTextStyle('12px', PALETTE.sapphireCss))
      .setOrigin(0.5, 0).setScrollFactor(0).setDepth(40);

    this.targetText = this.add.text(width / 2, 61, '', pixelTextStyle('10px', PALETTE.goldCss))
      .setOrigin(0.5, 0).setScrollFactor(0).setDepth(40);

    // 4. Счётчик кристаллов, убийств и очков
    createPixelPanel(this, width - 110, 41, 198, 26, PALETTE.panelDark, PALETTE.bronzeBorder, PALETTE.gold, 0.92)
      .setScrollFactor(0).setDepth(39);
    this.statsText = this.add.text(width - 110, 41, 'Кр: 0 | Уб: 0 | Оч: 0', pixelTextStyle('11px', PALETTE.parchment))
      .setOrigin(0.5, 0.5).setScrollFactor(0).setDepth(40);

    // 5. Бронзовая кнопка "ПАУЗА"
    const pauseX = width - 258;
    const pauseY = 41;
    const pauseBtnFrame = createPixelPanel(this, pauseX, pauseY, 84, 26, PALETTE.panelInner, PALETTE.bronzeBorder, PALETTE.gold, 0.96)
      .setScrollFactor(0).setDepth(41);
    const pauseBtnBg = this.add.rectangle(pauseX, pauseY, 84, 26, 0x000000, 0)
      .setScrollFactor(0).setDepth(41).setInteractive({ useHandCursor: true });
    const pauseBtnText = this.add.text(pauseX, pauseY, 'ПАУЗА', pixelTextStyle('11px', PALETTE.parchment))
      .setOrigin(0.5).setScrollFactor(0).setDepth(42);

    pauseBtnBg.on('pointerover', () => {
      drawPixelFrame(pauseBtnFrame, pauseX, pauseY, 84, 26, PALETTE.panelHover, PALETTE.gold, PALETTE.goldBright, 0.99);
      pauseBtnText.setColor(PALETTE.goldCss);
    });

    pauseBtnBg.on('pointerout', () => {
      drawPixelFrame(pauseBtnFrame, pauseX, pauseY, 84, 26, PALETTE.panelInner, PALETTE.bronzeBorder, PALETTE.gold, 0.96);
      pauseBtnText.setColor(PALETTE.parchment);
    });

    pauseBtnBg.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      this.togglePause();
    });

    // 6. Нижняя полоса подсказок
    this.add.rectangle(width / 2, height - 11, width, 22, PALETTE.bgDeep, 0.88).setScrollFactor(0).setDepth(39);
    const devHint = import.meta.env.DEV ? ' | K: тест (+50)' : '';
    this.add.text(
      width / 2,
      height - 11,
      window.matchMedia('(any-pointer: coarse)').matches ? 'Ведите пальцем: движение | Удар: атака | Удерживайте Блок для защиты' : `WASD/Стрелки: бег | ПРОБЕЛ/ЛКМ: удар | X/SHIFT: блок (-70%) | ESC/P: пауза${devHint}`,
      pixelTextStyle('11px', PALETTE.parchmentMuted),
    ).setOrigin(0.5).setScrollFactor(0).setDepth(40);

    // 7. Индикатор блока / рывка, баффов алтаря и указатель на алтарь
    this.blockLabel = this.add.text(width - 16, height - 30, '', pixelTextStyle('13px', PALETTE.goldCss))
      .setOrigin(1, 1).setScrollFactor(0).setDepth(40);
    this.buffText = this.add.text(16, 62, '', pixelTextStyle('12px', PALETTE.goldCss))
      .setOrigin(0, 0).setScrollFactor(0).setDepth(40);
    this.altarArrow = this.add.text(0, 0, '', pixelTextStyle('12px', PALETTE.goldCss, PALETTE.darkStrokeCss, 4))
      .setOrigin(0.5).setScrollFactor(0).setDepth(45).setVisible(false);
  }

  private formatClock(totalSeconds: number): string {
    const min = Math.floor(totalSeconds / 60);
    const sec = totalSeconds % 60;
    return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  }

  private updateStageUI(): void {
    const info = STAGES_INFO[this.stage] || STAGES_INFO[1];
    this.stageText.setText(info.badge);
    this.stageText.setColor(info.color);
  }

  private updateTargetUI(): void {
    if (this.stage === 1) {
      const remaining = Math.max(0, BALANCE.stage2Score - this.score);
      this.targetText.setText(`До Фазы 2: ${this.score}/${BALANCE.stage2Score} (осталось: ${remaining})`);
      this.targetText.setColor(PALETTE.sapphireCss);
    } else if (this.stage === 2) {
      this.targetText.setText(`До Фазы 3: ${this.score}/${STAGE_2_TARGET_SCORE} · ускорение финала`);
      this.targetText.setColor(PALETTE.goldCss);
    } else {
      this.targetText.setText(this.finalBoss ? 'Победите Небесного маршала' :
        `Вызов маршала: ${this.score}/${STAGE_3_TARGET_SCORE} · ускорение финала`);
      this.targetText.setColor(PALETTE.crimsonCss);
    }
  }

  private updateXpUI(): void {
    const ratio = Math.min(1, this.currentXP / this.nextLevelXP);
    const { width } = this.scale;
    this.xpFill.setSize(width * ratio, 10);
    this.xpText.setText(`УР. ${this.playerLevel} — ${Math.floor(ratio * 100)}%`);
  }

  private updateHpUI(): void {
    const ratio = Math.max(0, this.playerHP / this.playerMaxHP);
    this.hpFill.setSize(184 * ratio, 16);
    this.hpFill.setFillStyle(ratio > 0.5 ? PALETTE.emerald : ratio > 0.25 ? PALETTE.amber : PALETTE.crimson);
    this.hpText.setText(`HP ${this.playerHP}/${this.playerMaxHP}`);
  }

  private updateStatsUI(): void {
    this.statsText.setText(`Кр: ${this.totalCrystals} | Уб: ${this.kills} | Оч: ${this.score}`);
  }
}
