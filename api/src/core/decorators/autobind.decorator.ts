/**
 * Stage-3 ECMAScript method decorator that automatically binds `this`
 * to the class instance so controller methods can be passed directly as
 * Express route handlers without `.bind(controller)`.
 */
export function Autobind<This, Args extends unknown[], Return>(
  target: (this: This, ...args: Args) => Return,
  context: ClassMethodDecoratorContext<This, (this: This, ...args: Args) => Return>,
): void {
  if (context.kind !== 'method') {
    throw new Error('@Autobind can only be applied to class methods');
  }

  context.addInitializer(function (this: This) {
    const instance = this as Record<string | symbol, unknown>;
    instance[context.name] = target.bind(this);
  });
}
