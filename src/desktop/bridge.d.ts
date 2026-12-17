import type { NodeConfig, NodeStatus, NodeHistory } from './NetworkControls';
declare global {
    interface Window {
        desktop: {
            nodeStatus: () => Promise<NodeStatus>;
            nodeConfigure: (config: NodeConfig, chain?: string) => Promise<NodeStatus>;
            nodeHistory: (key: string, expected?: { chain?: string; network?: string; tip: string }, fromAddressBar?: boolean) => Promise<NodeHistory>;
            cancelHistory: () => Promise<void>;
            openContent: (url: string) => Promise<void>;
            confirmClose: (source: string) => Promise<boolean>;
            onCloseRequest: (callback: () => Promise<boolean>) => () => void;
            save: (source: string) => Promise<boolean>;
            texture: (source:string) => Promise<string>;
            model: (source:string) => Promise<string>;
        };
    }
}
