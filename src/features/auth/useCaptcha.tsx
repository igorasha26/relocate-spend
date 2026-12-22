import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ApiError } from '@/shared/api';
import { ENV } from '@/shared/config/env';
import { useI18n } from '@/shared/i18n';
import styles from './AuthForm.module.css';

/**
 * Капча Cloudflare Turnstile. В обычном случае невидима: проверка проходит в фоне,
 * окошко «Я не робот» появляется только при подозрении на бота.
 * Токен одноразовый: после каждого запроса к Supabase — reset().
 */
interface Turnstile {
  render(el: HTMLElement, options: Record<string, unknown>): string;
  reset(id: string): void;
  remove(id: string): void;
}
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let loading: Promise<Turnstile> | null = null;

function loadTurnstile(): Promise<Turnstile> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise<Turnstile>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT;
    script.async = true;
    // Неудачу не запоминаем: следующий вызов загрузит скрипт заново
    const fail = () => {
      loading = null;
      script.remove();
      reject(new Error('turnstile'));
    };
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : fail());
    script.onerror = fail;
    document.head.appendChild(script);
  });
  return loading;
}

const WAIT_MS = 20_000;
/** Когда на экране галочка «Я не робот», ждём дольше: человеку нужно её заметить и нажать. */
const INTERACTIVE_WAIT_MS = 120_000;

export interface Captcha {
  /** Блок для капчи — поставить в форму (обычно пустой и невидимый). */
  node: ReactNode;
  /** Дождаться токена (undefined — капча не настроена). */
  token: () => Promise<string | undefined>;
  /** Сбросить после запроса: токен одноразовый. */
  reset: () => void;
}

export function useCaptcha(): Captcha {
  const { language } = useI18n();
  const siteKey = ENV.turnstileSiteKey;
  // callback-ref: блок капчи может перемонтироваться при смене шага формы — тогда рендерим заново
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const widget = useRef<string | null>(null);
  const current = useRef<string | null>(null);
  const waiters = useRef<((token: string | null) => void)[]>([]);
  const interactive = useRef(false);
  /** Виджет сообщил об ошибке и ещё не восстановился. */
  const broken = useRef(false);

  const settle = (token: string | null) => {
    current.current = token;
    if (token) {
      waiters.current.forEach((resolve) => resolve(token));
      waiters.current = [];
    }
  };

  // Номер показа: загрузка, начатая для прежнего блока или языка, виджет уже не рисует
  const generation = useRef(0);

  /** Показать виджет, если его нет или он сломался (в том числе заново после неудачной загрузки скрипта). */
  const mount = useCallback(() => {
    if (!siteKey || !el) return;
    if (widget.current) {
      if (!broken.current) return;
      window.turnstile?.remove(widget.current);
      widget.current = null;
    }
    broken.current = false;
    interactive.current = false;
    const started = generation.current;
    loadTurnstile()
      .then((ts) => {
        if (started !== generation.current || widget.current) return;
        widget.current = ts.render(el, {
          sitekey: siteKey,
          appearance: 'interaction-only',
          theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
          language,
          callback: (token: string) => {
            broken.current = false;
            settle(token);
          },
          'expired-callback': () => settle(null),
          'error-callback': () => {
            broken.current = true;
            settle(null);
          },
          'before-interactive-callback': () => {
            broken.current = false;
            interactive.current = true;
          },
          'after-interactive-callback': () => {
            interactive.current = false;
          },
        });
      })
      .catch(() => {
        /* скрипт не загрузился: token() завершится ошибкой по времени, следующая попытка загрузит его снова */
      });
  }, [siteKey, language, el]);

  useEffect(() => {
    current.current = null;
    broken.current = false;
    mount();
    return () => {
      generation.current += 1;
      if (widget.current) window.turnstile?.remove(widget.current);
      widget.current = null;
    };
  }, [mount]);

  const token = useCallback(async () => {
    if (!siteKey) return undefined;
    if (current.current) return current.current;
    mount();
    return new Promise<string>((resolve, reject) => {
      const fail = () => reject(new ApiError(0, 'captcha_timeout', 'captcha timeout'));
      let timer = setTimeout(() => {
        if (interactive.current) timer = setTimeout(fail, INTERACTIVE_WAIT_MS - WAIT_MS);
        else fail();
      }, WAIT_MS);
      waiters.current.push((t) => {
        clearTimeout(timer);
        if (t) resolve(t);
      });
    });
  }, [siteKey, mount]);

  const reset = useCallback(() => {
    current.current = null;
    interactive.current = false;
    if (widget.current) window.turnstile?.reset(widget.current);
  }, []);

  return { node: siteKey ? <div ref={setEl} className={styles.captcha} /> : null, token, reset };
}
