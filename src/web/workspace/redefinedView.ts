import type { ViewSpec } from "@sincpro/web-composer";

/** A copy of a view with other members, its own left as it declared them: a name that is read when
 *  it is drawn (`entityView`'s) is not read now. */
export function redefinedView(spec: object, members: object): ViewSpec {
  return Object.defineProperties({} as ViewSpec, {
    ...Object.getOwnPropertyDescriptors(spec),
    ...Object.getOwnPropertyDescriptors(members),
  });
}
