import View from "@/views/privacy";
import { meta, type Params } from "@/lib/pages";
export const generateMetadata = async ({ params }: Params) => meta("/privacy", (await params).lang);
export default View;
