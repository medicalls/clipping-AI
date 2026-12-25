import View from "@/views/signedin";
import { meta, type Params } from "@/lib/pages";
export const generateMetadata = async ({ params }: Params) => meta("/signed-in", (await params).lang);
export default View;
