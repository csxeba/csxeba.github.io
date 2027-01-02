export function createPortraitRefresh(document) {
  let disposed = false;
  let count = 0;

  function replace(from, to) {
    for (const image of document?.querySelectorAll?.("img") ?? []) {
      if (image.src === from) {
        image.src = to;
      }
    }
  }

  function pending(url, loading, render) {
    if (url === null) {
      return null;
    }
    count += 1;
    const marked = `${url}#${count}`;
    void loading.then((loaded) => {
      if (disposed || !loaded) {
        return;
      }
      const final = render();
      if (final !== null) {
        replace(marked, final);
      }
    });
    return marked;
  }

  return {
    pending,
    dispose() {
      disposed = true;
    },
  };
}
