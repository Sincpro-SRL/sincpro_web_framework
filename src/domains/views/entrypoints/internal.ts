/** What the other domains take from this one, and no application does. */
export { OpensOnPage } from "@sincpro/web-framework/domains/views/adapters/page";
export { useWindowPhone } from "@sincpro/web-framework/domains/views/adapters/phone";
export { inSameView } from "@sincpro/web-framework/domains/views/components/recordView";
export { redefinedView } from "@sincpro/web-framework/domains/views/domain/redefinedView";
export {
  placementIn,
  useViewApi,
  useViewAround,
  useViewOf,
} from "@sincpro/web-framework/domains/views/services/view";
export {
  actionsIn,
  createViewActions,
  useOfferedInSearch,
  type ViewActions,
  ViewActionsContext,
} from "@sincpro/web-framework/domains/views/services/viewActions";
