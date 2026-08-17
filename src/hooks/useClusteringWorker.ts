import { useRef, useState, useEffect, useCallback } from 'react';
import { analyzeArticleHeat, heatLevelToColor } from '@/utils/topicClustering';
import { deserializeCluster } from '@/workers/clustering.worker.types';
import type { ClusterWorkerOutput } from '@/workers/clustering.worker.types';
import type { NewsArticle } from '@/types/news';
import type { StoryCluster } from '@/utils/topicClustering';

export interface ArticleHeat {
  heatLevel: number;
  color: string;
}

/** Build the id → heat overlay from clustering output. */
function buildHeatMap(clusters: StoryCluster[]): Map<string, ArticleHeat> {
  const map = new Map<string, ArticleHeat>();
  for (const cluster of clusters) {
    const color = heatLevelToColor(cluster.heatLevel);
    for (const a of cluster.articles) {
      map.set(a.id, { heatLevel: cluster.heatLevel, color });
      // Keep the cluster's own article copies consistent for popups/investigate
      a.heatLevel = cluster.heatLevel;
      a.color = color;
    }
  }
  return map;
}

export function useClusteringWorker() {
  const workerRef = useRef<Worker | null>(null);
  const requestIdRef = useRef(0);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastArticlesRef = useRef<NewsArticle[]>([]);
  const [clusters, setClusters] = useState<StoryCluster[]>([]);
  // Worker results arrive as structured clones — mutating them cannot update
  // the article objects React renders. Consumers apply this overlay instead.
  const [heatById, setHeatById] = useState<Map<string, ArticleHeat>>(() => new Map());
  const [isClustering, setIsClustering] = useState(false);

  const runSyncFallback = useCallback((articles: NewsArticle[]) => {
    const cs = analyzeArticleHeat(articles, 'international');
    setHeatById(buildHeatMap(cs));
    setClusters(cs);
    setIsClustering(false);
  }, []);

  useEffect(() => {
    let worker: Worker;
    try {
      worker = new Worker(
        new URL('../workers/clustering.worker.ts', import.meta.url),
        { type: 'module' }
      );
      worker.onmessage = (e: MessageEvent<ClusterWorkerOutput>) => {
        const { clusters: serialized, requestId } = e.data;
        if (requestId !== requestIdRef.current) return; // stale result
        const deserialized = serialized.map(deserializeCluster);
        setHeatById(buildHeatMap(deserialized));
        setClusters(deserialized);
        setIsClustering(false);
      };
      worker.onerror = () => {
        // Worker is broken — drop it so future runs use the sync path, and
        // recover the in-flight request immediately.
        worker.terminate();
        if (workerRef.current === worker) workerRef.current = null;
        runSyncFallback(lastArticlesRef.current);
      };
      workerRef.current = worker;
    } catch {
      workerRef.current = null;
    }
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      workerRef.current?.terminate();
    };
  }, [runSyncFallback]);

  const runClustering = useCallback((articles: NewsArticle[]) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      lastArticlesRef.current = articles;
      if (articles.length === 0) {
        setClusters([]);
        setHeatById(new Map());
        return;
      }
      setIsClustering(true);
      const id = ++requestIdRef.current;

      if (workerRef.current) {
        workerRef.current.postMessage({ articles, requestId: id });
      } else {
        runSyncFallback(articles);
      }
    }, 150);
  }, [runSyncFallback]);

  return { clusters, heatById, isClustering, runClustering };
}
