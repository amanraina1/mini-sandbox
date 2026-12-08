import { NotFoundError } from "../../errors/notFound.ts";
import { SandboxProvider } from "./interfaces/sandbox.interface.ts";
import { prisma } from "db/client"

// command to check the alloted memory (which should be 512 MB): 
// node -e "const fs=require('fs'),os=require('os'); const mem=Math.round(fs.readFileSync('/sys/fs/cgroup/memory.max','utf8')/1048576); const [q,p]=fs.readFileSync('/sys/fs/cgroup/cpu.max','utf8').trim().split(' '); console.log('\n\x1b[36m[Container]\x1b[0m',os.hostname(),'\n\x1b[36m[Limits]   \x1b[0m',mem+' MB RAM | '+(q/p)+' vCPU\n\x1b[36m[Runtime]  \x1b[0m Node',process.version,'\n\x1b[32m[Status]    Isolated sandbox active.\x1b[0m\n')"

export class SandboxService {

    constructor(private readonly provider: SandboxProvider) {}

    async createContainer() : Promise<string> {

        let containerId = await this.provider.createContainer();

        const sandbox = await prisma.sandbox.create({
            data: {
                containerId,
                status: "active"
            }
        });

        return sandbox.id
    }

    async getContainers() {

        let containers = await prisma.sandbox.findMany({
            where: {
                status: "active"
            },
            orderBy: {
                createdAt: "desc"
            }
        })

        return containers;
    }

    async deleteContainer(sandboxId: string) {

        const sandbox = await prisma.sandbox.findFirst({
            where: {
                id: sandboxId,
                status: "active",
            },
        });

        if (!sandbox) {
            throw new NotFoundError("invalid sandbox id shared")
        }

        await this.provider.deleteContainer(sandbox.containerId);

        await prisma.sandbox.update({
            where: {
                id: sandboxId,
            },
            data: {
                status: "deleted",
            },
        });
    }

    async startRepl(sandboxId: string) {

        const sandbox = await prisma.sandbox.findFirst({
            where: {
                id: sandboxId,
                status: "active"
            }
        });

        if(!sandbox) {
            throw new NotFoundError("Sandbox with this id doesn't exists")
        }

        const sessionId = await this.provider.startRepl(sandbox.containerId)

        return sessionId;
    }

    stopRepl(sessionId: string) {

        this.provider.stopRepl(sessionId);
    }

    async writeToRepl(sessionId: string, input: string) {

        this.provider.writeToRepl(sessionId, input);
    }

    getReplEmitter(sessionId: string) {

        let emitter = this.provider.getReplEmitter(sessionId);

        if (!emitter) {
            console.log(
            `[REPL STREAM] ERROR: Session not found for sessionId: ${sessionId}`
            );
            throw new NotFoundError("Session not found")
        }

        return emitter;
    }
}
