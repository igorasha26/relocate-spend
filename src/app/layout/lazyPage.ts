import { lazy, useEffect, useState, type ComponentType } from 'react';

/**
 * lazy() с защитой от «потерянных» файлов: после выхода новой версии старые файлы экранов
 * удаляются с хостинга, а во время выкладки новый файл может ещё не приехать. Тогда один раз
 * обновляем страницу (см. __recoverAssets в index.html), а если не помогло — показываем ErrorBoundary.
 *
 * Обновляем, только пока открыт сам незагрузившийся экран: на нём ещё нечего терять. Если человек
 * успел уйти (например, обратно к форме траты), страницу не трогаем.
 */
export function lazyPage<T extends ComponentType<object>>(load: () => Promise<T>) {
  return lazy(async (): Promise<{ default: ComponentType<object> }> => {
    try {
      return { default: await load() };
    } catch (error) {
      return { default: recoverPage(error) };
    }
  });
}

function recoverPage(error: unknown) {
  return function RecoverPage() {
    const [failed, setFailed] = useState(false);
    useEffect(() => {
      let open = true;
      void (window.__recoverAssets?.(() => open) ?? Promise.resolve(false)).then((reloading) => {
        if (open && !reloading) setFailed(true);
      });
      return () => {
        open = false;
      };
    }, []);
    if (failed) throw error;
    return null;
  };
}
