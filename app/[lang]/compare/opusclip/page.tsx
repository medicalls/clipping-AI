import View from "@/views/opusclip";
import { meta, type Params } from "@/lib/pages";
export const generateMetadata = async ({ params }: Params) => meta("/compare/opusclip", (await params).lang);
export default View;
