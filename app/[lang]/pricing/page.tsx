import View from "@/views/pricing";
import { meta, type Params } from "@/lib/pages";
export const generateMetadata = async ({ params }: Params) => meta("/pricing", (await params).lang);
export default View;
