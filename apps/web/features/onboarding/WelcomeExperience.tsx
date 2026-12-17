'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Check, ChevronLeft, Info } from 'lucide-react';
import { useAuthSession } from '@/features/auth/auth-session-provider';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { MkIcon, type MkIconConcept } from '@/components/ui/MkIcon';
import { MK_GEAR_PATH } from '@/features/marketing/pages/mk-cycle-hub';
import { ACTION_STEPS } from '@/lib/marco-central';
import { DOMAINS, type DomainKey } from '@/lib/mk-system';
import { apiUpdateWelcome } from '@/lib/api';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { lifeSliceEnabled } from '@/lib/life/life-slice-gate';
import {
  clearWelcomePass,
  destinationFor,
  WELCOME_VERSION,
  writeWelcomePass,
  type WelcomeIntent,
  type WelcomeState,
} from '@/lib/welcome';
import styles from './Welcome.module.css';

type MethodPhaseId = 'descubre' | 'disena' | 'actua';

const PILLARS: {
  concept: MkIconConcept;
  name: string;
  verb: string;
  description: string;
}[] = [
  {
    concept: 'pillar.espiritu',
    name: 'Espíritu',
    verb: 'Orienta',
    description: 'Tu identidad, tus valores y el propósito que da dirección a tu vida.',
  },
  {
    concept: 'pillar.mente',
    name: 'Mente',
    verb: 'Diseña',
    description: 'El criterio y la estrategia que convierten tu dirección en decisiones.',
  },
  {
    concept: 'pillar.cuerpo',
    name: 'Cuerpo',
    verb: 'Materializa',
    description: 'La energía, la disciplina y las acciones que llevan tus decisiones a la realidad.',
  },
];

const AREA_CONCEPT: Record<DomainKey, MkIconConcept> = {
  mentalidad: 'territory.mentalidad',
  relaciones: 'territory.relaciones',
  financiero: 'territory.finanzas',
  corporal: 'territory.salud_fisica',
};

const AREAS = DOMAINS.map((domain) => ({
  concept: AREA_CONCEPT[domain.key],
  name: domain.label,
  line: domain.question,
}));

const METHOD_CHOICES: {
  intent: Exclude<WelcomeIntent, 'explore'>;
  title: string;
  line: string;
  cta: string;
  concept: MkIconConcept;
}[] = [
  {
    intent: 'organize',
    title: 'Ordenar mi semana',
    line: 'Haz espacio para tus compromisos y prioridades.',
    cta: 'Ordenar mi semana',
    concept: 'plan.organizacion',
  },
  {
    intent: 'change',
    title: 'Construir un cambio',
    line: 'Convertir una intención en un plan.',
    cta: 'Crear un plan',
    concept: 'tool.disenar',
  },
  {
    intent: 'know',
    title: 'Conocerme mejor',
    line: 'Comprende tu realidad con honestidad.',
    cta: 'Elegir un ámbito',
    concept: 'tool.exploracion',
  },
  {
    intent: 'direction',
    title: 'Definir mi dirección',
    line: 'Dale sentido a lo que quieres construir.',
    cta: 'Ir a mi dirección',
    concept: 'tool.direccion',
  },
];

const OP_LEAD = [
  'Determina qué necesita atención y qué quieres conseguir.',
  'Lleva tus decisiones a acciones concretas.',
  'Deja constancia de tus acciones, avances y dificultades.',
  'Contrasta lo que hiciste con el resultado que buscabas.',
  'Adapta tu plan a lo que aprendiste y a tu realidad.',
] as const;

const METHOD_COPY: { id: MethodPhaseId; name: string; text: string }[] = [
  { id: 'descubre', name: 'Descubre', text: 'Comprende tu realidad.' },
  { id: 'disena', name: 'Diseña', text: 'Dale estructura a tu intención.' },
  { id: 'actua', name: 'Actúa', text: 'Lleva tus decisiones a la realidad.' },
];

type Scene = 1 | 2 | 3 | 4;

function isScene(value: number): value is Scene {
  return value === 1 || value === 2 || value === 3 || value === 4;
}

export function WelcomeExperience() {
  const router = useRouter();
  const search = useSearchParams();
  const { status, user, refresh } = useAuthSession();
  const [scene, setScene] = useState<Scene>(1);
  const [direction, setDirection] = useState<'forward' | 'backward'>('forward');
  const [activeOp, setActiveOp] = useState(0);
  const [gearAngle, setGearAngle] = useState(0);
  const [openPillar, setOpenPillar] = useState<string>('Espíritu');
  const pickedRef = useRef<Exclude<WelcomeIntent, 'explore'> | null>(null);
  const played = useRef<Set<Scene>>(new Set());
  const [playIntro, setPlayIntro] = useState(true);
  const [methodSheetOpen, setMethodSheetOpen] = useState(false);
  const [picked, setPicked] = useState<Exclude<WelcomeIntent, 'explore'> | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [figureOk, setFigureOk] = useState(true);
  const stored = useRef<WelcomeState | null>(null);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const booted = useRef(false);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const methodTriggerRef = useRef<HTMLButtonElement | null>(null);
  const prevSceneRef = useRef<Scene>(1);

  const replay = search.get('repaso') === '1'
    || stored.current?.status === 'completed'
    || stored.current?.status === 'skipped'
    || user?.welcome?.status === 'completed'
    || user?.welcome?.status === 'skipped';

  useEffect(() => {
    if (status === 'guest') {
      router.replace('/login?next=%2Fbienvenida');
    }
  }, [status, router]);

  useEffect(() => {
    if (!user || booted.current) return;
    booted.current = true;
    stored.current = user.welcome ?? null;
    if (user.welcome?.status === 'in_progress' && isScene(user.welcome.scene) && search.get('repaso') !== '1') {
      if (user.welcome.scene === 2) setGearAngle(-22);
      setScene(user.welcome.scene);
      prevSceneRef.current = user.welcome.scene;
    }
  }, [user, search]);

  useEffect(() => {
    if (prevSceneRef.current !== scene) {
      prevSceneRef.current = scene;
      setMethodSheetOpen(false);
      headingRef.current?.focus({ preventScroll: true });
    }
  }, [scene]);

  useEffect(() => {
    if (scene !== 2 || !playIntro) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setGearAngle(0);
      return;
    }
    const id = window.requestAnimationFrame(() => setGearAngle(0));
    return () => window.cancelAnimationFrame(id);
  }, [scene, playIntro]);

  function remember(next: WelcomeState | null) {
    if (next) stored.current = next;
  }

  function enqueue(task: () => Promise<void>) {
    chain.current = chain.current.then(task, task);
  }

  function save(body: {
    status: 'in_progress' | 'skipped' | 'completed';
    scene: Scene;
    intent: WelcomeIntent | null;
    confirmIntent?: boolean;
  }) {
    if (!user || replay) return;
    enqueue(async () => {
      const token = getAccessToken();
      if (!token) return;
      const base = stored.current?.version === WELCOME_VERSION ? stored.current.updatedAt : null;
      try {
        const result = await apiUpdateWelcome(token, {
          version: WELCOME_VERSION,
          status: body.status,
          scene: body.scene,
          intent: body.intent,
          baseUpdatedAt: base,
          confirmIntent: body.confirmIntent === true,
        });
        remember(result.welcome);
        clearWelcomePass(user.id);
        await refresh({ force: true });
      } catch {
        writeWelcomePass(user.id, {
          status: body.status,
          scene: body.scene,
          intent: body.intent,
          pending: true,
        });
        setNotice('No pudimos guardar este paso. Puedes seguir igual.');
      }
    });
  }

  function leave(href: string) {
    router.push(href);
  }

  function selectOp(index: number) {
    setActiveOp(index);
    setGearAngle((current) => {
      const target = index * 72;
      const norm = ((current % 360) + 360) % 360;
      let delta = target - norm;
      if (delta > 180) delta -= 360;
      if (delta < -180) delta += 360;
      return current + delta;
    });
  }

  function go(next: Scene) {
    const first = !played.current.has(next);
    played.current.add(scene);
    if (next === 2 && first) setGearAngle(-22);
    setPlayIntro(first);
    setDirection(next >= scene ? 'forward' : 'backward');
    setConfirming(false);
    setScene(next);
    if (!replay && user?.welcome?.status !== 'completed' && user?.welcome?.status !== 'skipped') {
      save({ status: 'in_progress', scene: next, intent: null });
    }
  }

  async function skip() {
    if (!replay) {
      save({ status: 'skipped', scene, intent: null });
      await chain.current;
    }
    leave('/panel');
  }

  function finish(intent: WelcomeIntent, confirmIntent = false) {
    const href = destinationFor(intent).href;
    if (!replay) {
      save({ status: 'completed', scene: 4, intent, confirmIntent: true });
      if (href === '/panel') {
        void chain.current.then(() => leave(href));
        return;
      }
      leave(href);
      return;
    }
    if (!confirmIntent) {
      leave(href);
      return;
    }
    if (!user) return;
    enqueue(async () => {
      const token = getAccessToken();
      if (!token) {
        leave(href);
        return;
      }
      const base = stored.current?.version === WELCOME_VERSION ? stored.current.updatedAt : user.welcome?.updatedAt ?? null;
      try {
        const result = await apiUpdateWelcome(token, {
          version: WELCOME_VERSION,
          status: 'completed',
          scene: 4,
          intent,
          baseUpdatedAt: base,
          confirmIntent: true,
        });
        remember(result.welcome);
        clearWelcomePass(user.id);
        await refresh({ force: true });
      } catch {
        setNotice('No pudimos recordar este camino. Igual puedes entrar ahora.');
      }
      leave(href);
    });
  }

  function selectIntent(intent: Exclude<WelcomeIntent, 'explore'>) {
    pickedRef.current = intent;
    setPicked(intent);
    setConfirming(false);
  }

  function chooseAndGo() {
    const intent = pickedRef.current;
    if (!intent) return;
    if (replay) {
      setConfirming(true);
      return;
    }
    finish(intent);
  }

  if (status !== 'authenticated') {
    return <div className={styles.shell} data-mk-surface="welcome" />;
  }

  const choices = lifeSliceEnabled()
    ? METHOD_CHOICES.filter((choice) => choice.intent !== 'organize')
    : METHOD_CHOICES;
  const cta = picked
    ? choices.find((choice) => choice.intent === picked)?.cta ?? 'Elige una opción para continuar'
    : 'Elige una opción para continuar';
  const operation = ACTION_STEPS[activeOp] ?? ACTION_STEPS[0];
  const dirClass = direction === 'backward' ? styles.sceneBack : styles.sceneForward;

  return (
    <div className={styles.shell} data-mk-surface="welcome">
      <header className={styles.top}>
        <div className={styles.topLeft}>
          {scene > 1 ? (
            <Button
              variant="ghost"
              className={styles.navBtn}
              onClick={() => go((scene - 1) as Scene)}
            >
              <ChevronLeft size={16} aria-hidden="true" />
              <span>Atrás</span>
            </Button>
          ) : null}
        </div>

        <ol className={styles.progress} aria-label={`Escena ${scene} de 4`}>
          {([1, 2, 3, 4] as const).map((item) => {
            const state = item === scene ? 'current' : item < scene ? 'done' : 'upcoming';
            return (
              <li
                key={item}
                className={styles.mark}
                data-state={state}
                aria-current={item === scene ? 'step' : undefined}
              >
                <span className={styles.markFill} aria-hidden="true" />
              </li>
            );
          })}
        </ol>

        <div className={styles.topRight}>
          <Button variant="ghost" className={styles.navBtn} onClick={skip}>
            Omitir introducción
          </Button>
        </div>
      </header>

      <main className={styles.stage}>
        {scene === 1 ? (
          <section
            key="scene-1"
            className={`${styles.scene} ${playIntro ? dirClass : styles.sceneStill} ${playIntro ? styles.play : ''} ${styles.identity}`}
            aria-labelledby="welcome-title"
          >
            {figureOk ? (
              <figure className={styles.figure} aria-hidden="true">
                <div className={styles.figureAmbient} />
                <img
                  className={styles.figureDark}
                  src="/images/landing/statue-beam-dark-sm.webp"
                  srcSet="/images/landing/statue-beam-dark-sm.webp 1280w, /images/landing/statue-beam-dark.webp 1920w"
                  sizes="(min-width: 900px) 56vw, 100vw"
                  width={1280}
                  height={720}
                  alt=""
                  decoding="async"
                  onError={() => setFigureOk(false)}
                />
                <img
                  className={styles.figureLit}
                  src="/images/landing/statue-beam-lit-sm.webp"
                  srcSet="/images/landing/statue-beam-lit-sm.webp 1280w, /images/landing/statue-beam-lit.webp 1920w"
                  sizes="(min-width: 900px) 56vw, 100vw"
                  width={1280}
                  height={720}
                  alt=""
                  fetchPriority="high"
                  decoding="async"
                  onError={() => setFigureOk(false)}
                />
                <div className={styles.figureBeamSweep} />
                <div className={styles.figureCalm} aria-hidden="true" />
                <div className={styles.figureVignette} />
              </figure>
            ) : null}

            <div className={styles.identityCopy}>
              <div className={styles.brandLockup}>
                <img
                  className={styles.shield}
                  src="/brand/mk-shield.png"
                  width={40}
                  height={38}
                  alt=""
                />
                <div className={styles.brandMeta}>
                  <span className={styles.brandName}>MAXIMUS KRATOS</span>
                  <span className={styles.brandRule} aria-hidden="true" />
                </div>
              </div>

              <h1
                id="welcome-title"
                ref={headingRef}
                tabIndex={-1}
                className={styles.heroTitle}
              >
                <span>Gobierna tu vida.</span>
                <span>Construye con propósito.</span>
              </h1>

              <p className={styles.support}>
                Comprende tu realidad, define tu dirección y actúa en coherencia con tus decisiones.
              </p>
              <p className={styles.triad}>Autodominio. Propósito. Coherencia.</p>

              <div className={styles.actions}>
                <Button variant="primary" size="lg" block onClick={() => go(2)}>
                  Descubrir Maximus Kratos
                </Button>
              </div>
            </div>
          </section>
        ) : null}

        {scene === 2 ? (
          <section
            key="scene-2"
            className={`${styles.scene} ${playIntro ? dirClass : styles.sceneStill} ${playIntro ? styles.play : ''} ${styles.method}`}
            aria-labelledby="method-title"
          >
            <div className={styles.sceneHeader}>
              <p className={styles.kicker}>El método MK</p>
              <h1
                id="method-title"
                ref={headingRef}
                tabIndex={-1}
                className={styles.sceneTitle}
              >
                El cambio necesita estructura.
              </h1>
              <p className={styles.lead}>
                Un sistema para convertir tus decisiones en acciones y aprender de sus resultados.
              </p>
            </div>

            <div className={styles.methodGrid}>
              <div className={styles.gearStage}>
                <div
                  className={styles.gearRotor}
                  style={{ transform: `rotate(${gearAngle}deg)` }}
                >
                  <svg className={styles.gearSvg} viewBox="0 0 100 100" aria-hidden="true">
                    <circle className={styles.gearPlate} cx="50" cy="50" r="36.5" />
                    <circle className={styles.gearGuide} cx="50" cy="50" r="28" />
                    <path className={styles.gearRim} d={MK_GEAR_PATH} />
                    <circle className={styles.gearRing} cx="50" cy="50" r="28" />
                    <circle className={styles.gearBore} cx="50" cy="50" r="21" />
                  </svg>
                </div>
                <img className={styles.gearMark} src="/brand/mk-shield.png" alt="" width="64" height="60" />
                {ACTION_STEPS.map((step, index) => {
                  const angle = (-90 + index * 72) * (Math.PI / 180);
                  const selected = activeOp === index;
                  return (
                    <button
                      key={step.title}
                      type="button"
                      className={`${styles.gearStop} ${selected ? styles.gearStopOn : ''}`}
                      style={{
                        left: `calc(50% + ${Math.cos(angle).toFixed(4)} * var(--orbit, 43%))`,
                        top: `calc(50% + ${Math.sin(angle).toFixed(4)} * var(--orbit, 43%))`,
                      }}
                      aria-pressed={selected}
                      onClick={() => selectOp(index)}
                    >
                      {step.title}
                    </button>
                  );
                })}
              </div>

              <div className={styles.methodRead}>
                <p className={styles.opLine}>
                  <span className={styles.opName}>{operation.title}.</span>
                  {` ${OP_LEAD[activeOp] ?? operation.body}`}
                </p>
                <p className={styles.kicker}>Tres formas de comenzar</p>
                <div className={styles.starts} role="group" aria-label="Tres formas de comenzar">
                  {METHOD_COPY.map((phase) => (
                    <div key={phase.id} className={styles.start}>
                      <span className={styles.startName}>{phase.name}</span>
                      <span className={styles.startText}>{phase.text}</span>
                    </div>
                  ))}
                </div>
                <p className={styles.lead}>Empieza desde donde estés.</p>
                <Button
                  ref={methodTriggerRef}
                  variant="ghost"
                  className={styles.methodInfoBtn}
                  onClick={() => setMethodSheetOpen(true)}
                >
                  <Info size={16} aria-hidden="true" />
                  <span>Ver el método en acción</span>
                </Button>
              </div>
            </div>

            <div className={styles.actionsRow}>
              <Button variant="primary" size="lg" onClick={() => go(3)}>
                Continuar
              </Button>
            </div>

            <BottomSheet
              open={methodSheetOpen}
              onOpenChange={setMethodSheetOpen}
              finalFocus={methodTriggerRef}
              title="El método en acción"
              description="Cómo se entra al sistema, y un ejemplo de situación, cambio, acción y resultado."
              actions={(
                <Button variant="secondary" block onClick={() => setMethodSheetOpen(false)}>
                  Cerrar
                </Button>
              )}
            >
              <div className={styles.sheetDefinitions}>
                {ACTION_STEPS.map((step) => (
                  <div key={step.title} className={styles.sheetDefItem}>
                    <div>
                      <p className={styles.sheetDefTitle}>{step.title}</p>
                      <p className={styles.sheetDefText}>{step.body}</p>
                    </div>
                  </div>
                ))}
                <div className={styles.sheetDefItem}>
                  <div>
                    <p className={styles.sheetDefTitle}>Descubre</p>
                    <p className={styles.sheetDefText}>Mira tu realidad con honestidad. Reconoce tus fortalezas, dificultades y patrones.</p>
                  </div>
                </div>
                <div className={styles.sheetDefItem}>
                  <div>
                    <p className={styles.sheetDefTitle}>Diseña</p>
                    <p className={styles.sheetDefText}>Dale estructura a tu intención. Define lo que quieres construir y cómo vas a hacerlo.</p>
                  </div>
                </div>
                <div className={styles.sheetDefItem}>
                  <div>
                    <p className={styles.sheetDefTitle}>Actúa</p>
                    <p className={styles.sheetDefText}>Materializa tus decisiones. Lleva tus planes a la vida cotidiana y observa lo que consigues.</p>
                  </div>
                </div>
                <div className={styles.sheetDefItem}>
                  <div>
                    <p className={styles.sheetDefTitle}>Revisa y ajusta</p>
                    <p className={styles.sheetDefText}>Aprende de lo vivido y ajusta aquello que necesite cambiar.</p>
                  </div>
                </div>
                <div className={styles.sheetDefItem}>
                  <div>
                    <p className={styles.sheetDefTitle}>Situación</p>
                    <p className={styles.sheetDefText}>Me cuesta desconectar del trabajo por las tardes.</p>
                  </div>
                </div>
                <div className={styles.sheetDefItem}>
                  <div>
                    <p className={styles.sheetDefTitle}>Cambio buscado</p>
                    <p className={styles.sheetDefText}>Quiero reservar tres tardes para estar presente con mi familia.</p>
                  </div>
                </div>
                <div className={styles.sheetDefItem}>
                  <div>
                    <p className={styles.sheetDefTitle}>Acción</p>
                    <p className={styles.sheetDefText}>Cerrar el trabajo a las 19:00 en los días elegidos.</p>
                  </div>
                </div>
                <div className={styles.sheetDefItem}>
                  <div>
                    <p className={styles.sheetDefTitle}>Resultado</p>
                    <p className={styles.sheetDefText}>Si esas tardes quedaron para estar con la familia. Cerrar a las 19:00 no demuestra por sí solo ese resultado.</p>
                  </div>
                </div>
                <div className={styles.sheetDefItem}>
                  <div>
                    <p className={styles.sheetDefTitle}>Aprendizaje</p>
                    <p className={styles.sheetDefText}>Si la acción ocurrió y el resultado no, lo que se ajusta es el plan.</p>
                  </div>
                </div>
              </div>
            </BottomSheet>
          </section>
        ) : null}

        {scene === 3 ? (
          <section
            key="scene-3"
            className={`${styles.scene} ${playIntro ? dirClass : styles.sceneStill} ${playIntro ? styles.play : ''} ${styles.life}`}
            aria-labelledby="life-title"
          >
            <div className={styles.sceneHeader}>
              <h1
                id="life-title"
                ref={headingRef}
                tabIndex={-1}
                className={styles.sceneTitle}
              >
                Arquitectura del sentido.
              </h1>
            </div>

            <div className={styles.integralGrid}>
              <div className={`${styles.familyBlock} ${styles.pillarsFamily}`}>
                <div className={styles.familyHead}>
                  <p className={styles.familyLead}>Tres pilares. Una vida en coherencia.</p>
                </div>

                <div className={styles.emblemRow}>
                  {PILLARS.map((pillar) => {
                    const open = openPillar === pillar.name;
                    return (
                      <button
                        key={pillar.name}
                        type="button"
                        className={`${styles.emblem} ${open ? styles.emblemOn : ''}`}
                        aria-expanded={open}
                        onClick={() => setOpenPillar(pillar.name)}
                      >
                        <span className={styles.pillarEmblem} aria-hidden="true">
                          <MkIcon concept={pillar.concept} size={32} />
                        </span>
                        <span className={styles.pillarName}>{pillar.name}</span>
                        <span className={styles.pillarVerb}>{pillar.verb}</span>
                      </button>
                    );
                  })}
                </div>
                <p className={styles.pillarReveal} aria-live="polite">
                  {PILLARS.find((pillar) => pillar.name === openPillar)?.description}
                </p>
                <p className={styles.triad}>Lo que valoras. Lo que decides. Lo que haces.</p>
              </div>

              <div className={`${styles.familyBlock} ${styles.areasFamily}`}>
                <div className={styles.familyHead}>
                  <p className={styles.kicker}>Desarrollo integral</p>
                  <h2 className={styles.familyTitle}>Cuatro ámbitos de tu vida.</h2>
                </div>

                <div className={styles.territoriesGrid}>
                  {AREAS.map((area) => (
                    <article key={area.name} className={styles.territoryTile}>
                      <span className={styles.territoryEmblem} aria-hidden="true">
                        <MkIcon concept={area.concept} size={26} />
                      </span>
                      <div className={styles.territoryBody}>
                        <h3 className={styles.territoryName}>{area.name}</h3>
                        <p className={styles.territoryLine}>{area.line}</p>
                      </div>
                    </article>
                  ))}
                </div>
                <p className={styles.triad}>Empieza por aquello que hoy merece tu atención.</p>
              </div>
            </div>

            <div className={styles.actionsRow}>
              <Button variant="primary" size="lg" onClick={() => go(4)}>
                Continuar
              </Button>
            </div>
          </section>
        ) : null}

        {scene === 4 ? (
          <section
            key="scene-4"
            className={`${styles.scene} ${playIntro ? dirClass : styles.sceneStill} ${playIntro ? styles.play : ''} ${styles.choiceScene}`}
            aria-labelledby="choice-title"
          >
            <div className={styles.choiceHeader}>
              <p className={styles.kicker}>Tu punto de partida</p>
              <h1
                id="choice-title"
                ref={headingRef}
                tabIndex={-1}
                className={styles.sceneTitle}
              >
                ¿Qué quieres comenzar a construir?
              </h1>
              <p className={styles.lead}>
                No necesitas tener todo resuelto para dar el primer paso.
              </p>
            </div>

            <fieldset className={styles.choices}>
              <legend className={styles.srOnly}>Elige tu primera intención</legend>
              {choices.map((choice) => {
                const selected = picked === choice.intent;
                return (
                  <label
                    key={choice.intent}
                    className={`${styles.choice} ${selected ? styles.choiceOn : ''}`}
                    data-selected={selected ? 'true' : 'false'}
                    onPointerDown={(event) => {
                      if (event.button !== 0) return;
                      selectIntent(choice.intent);
                    }}
                  >
                    <input
                      type="radio"
                      name="welcome-intent"
                      value={choice.intent}
                      checked={selected}
                      onChange={() => selectIntent(choice.intent)}
                    />
                    <span className={styles.choiceIcon} aria-hidden="true">
                      <MkIcon concept={choice.concept} size={24} />
                    </span>
                    <span className={styles.choiceText}>
                      <span className={styles.choiceTitle}>{choice.title}</span>
                      <span className={styles.choiceLine}>{choice.line}</span>
                    </span>
                    <span
                      className={`${styles.choiceRadio} ${selected ? styles.choiceRadioOn : ''}`}
                      aria-hidden="true"
                    >
                      {selected ? <Check size={14} strokeWidth={2.5} className={styles.choiceCheck} /> : null}
                    </span>
                  </label>
                );
              })}
            </fieldset>

            {confirming && picked ? (
              <div className={styles.confirm}>
                <p>
                  Puedes entrar ahora, o pedir que Inicio te proponga este camino solo cuando todavía no haya otra actividad.
                </p>
                <div className={styles.confirmActions}>
                  <Button variant="primary" size="lg" onClick={() => finish(picked, true)}>
                    Usar este camino
                  </Button>
                  <Button variant="ghost" onClick={() => finish(picked, false)}>
                    Solo ir ahora
                  </Button>
                </div>
              </div>
            ) : (
              <div className={styles.choiceActions}>
                <Button
                  variant="primary"
                  size="lg"
                  disabled={!picked}
                  onClick={chooseAndGo}
                >
                  {cta}
                </Button>
                <Button variant="ghost" onClick={() => finish('explore')}>
                  Explorar por mi cuenta
                </Button>
              </div>
            )}
          </section>
        ) : null}

        {notice ? <p className={styles.notice} role="status">{notice}</p> : null}
      </main>
    </div>
  );
}
