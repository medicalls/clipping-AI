import View from "@/views/autopilot";
import { meta, type Params } from "@/lib/pages";
export const generateMetadata = async ({ params }: Params) => meta("/studio/autopilot", (await params).lang);
export default View;
