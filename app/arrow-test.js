// Isolated syntax probe: a parse error must not stop the ES5 controller.
window.arrowOK = (() => true)();
