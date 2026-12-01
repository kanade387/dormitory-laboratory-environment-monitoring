export function createDispatcher(store) {
  return function dispatch(alert) {
    const id = store.saveAlert(alert);
    // The notification adapter is simulated in the starter project.
    store.finishAlert(id, 'simulated', 'simulated');
  };
}
