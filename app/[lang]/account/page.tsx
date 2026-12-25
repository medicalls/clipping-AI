import View from "@/views/account";
import { meta, type Params } from "@/lib/pages";
export const generateMetadata = async ({ params }: Params) => meta("/account", (await params).lang);
export default View;
