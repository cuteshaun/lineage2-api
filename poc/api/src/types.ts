/**
 * Shape of the existing framework-agnostic route modules under
 * src/app/api/** (Web Request in, Web Response out). Params are typed
 * loosely here because each module declares its own param object.
 */
export interface RouteModule {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  GET: (request: Request, ctx: { params: Promise<any> }) => Response | Promise<Response>;
  OPTIONS: () => Response | Promise<Response>;
}
