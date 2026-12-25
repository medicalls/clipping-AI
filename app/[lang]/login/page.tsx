import View from "@/views/login";
import { meta, type Params } from "@/lib/pages";
export const generateMetadata = async ({ params }: Params) => meta("/login", (await params).lang);
export default View;
