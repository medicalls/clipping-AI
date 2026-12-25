import View from "@/views/home";
import { meta, type Params } from "@/lib/pages";
export const generateMetadata = async ({ params }: Params) => meta("/", (await params).lang);
export default View;
