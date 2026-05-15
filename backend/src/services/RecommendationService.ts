import { Op } from 'sequelize';
import { Ticket, TfidfVector, ReplyRecommendation, TicketActivity } from '../models';
import sequelize from '../config/database';

const MAX_VECTOR_DIMENSIONS = 2000;

export class RecommendationService {
    tokenize(text: string): string[] {
        if (!text) return [];
        return text
            .toLowerCase()
            .replace(/[^\w\u4e00-\u9fa5\s]/g, ' ')
            .split(/\s+/)
            .filter((word) => word.length > 1);
    }

    calculateTfIdf(documents: string[][]): Array<Record<string, number>> {
        const docCount = documents.length;
        const idf: Record<string, number> = {};
        const allWords = new Set<string>();

        documents.forEach((doc) => {
            const uniqueWords = new Set(doc);
            uniqueWords.forEach((word) => {
                allWords.add(word);
                idf[word] = (idf[word] || 0) + 1;
            });
        });

        Object.keys(idf).forEach((word) => {
            idf[word] = Math.log((docCount + 1) / (idf[word] + 1)) + 1;
        });

        const topWords = Object.entries(idf)
            .sort((a, b) => b[1] - a[1])
            .slice(0, MAX_VECTOR_DIMENSIONS)
            .map(([word]) => word);

        const wordIndex: Record<string, number> = {};
        topWords.forEach((word, index) => {
            wordIndex[word] = index;
        });

        return documents.map((doc) => {
            const tf: Record<string, number> = {};
            doc.forEach((word) => {
                if (wordIndex[word] !== undefined) {
                    tf[word] = (tf[word] || 0) + 1;
                }
            });

            const docLength = doc.length || 1;
            const vector: Record<string, number> = {};

            Object.keys(tf).forEach((word) => {
                vector[word] = (tf[word] / docLength) * idf[word];
            });

            return vector;
        });
    }

    cosineSimilarity(vec1: Record<string, number>, vec2: Record<string, number>): number {
        const allWords = new Set([...Object.keys(vec1), ...Object.keys(vec2)]);

        let dotProduct = 0;
        let norm1 = 0;
        let norm2 = 0;

        allWords.forEach((word) => {
            const v1 = vec1[word] || 0;
            const v2 = vec2[word] || 0;
            dotProduct += v1 * v2;
            norm1 += v1 * v1;
            norm2 += v2 * v2;
        });

        if (norm1 === 0 || norm2 === 0) return 0;
        return dotProduct / (Math.sqrt(norm1) * Math.sqrt(norm2));
    }

    async calculateAllVectors(): Promise<void> {
        const tickets = await Ticket.findAll({
            where: { status: { [Op.in]: ['resolved', 'closed'] } },
            include: [
                {
                    model: TicketActivity,
                    as: 'activities',
                    where: { activityType: 'reply_added' },
                    required: false,
                    order: [['createdAt', 'DESC']],
                },
            ],
        });

        const documents = tickets.map((ticket) =>
            this.tokenize(`${ticket.title} ${ticket.description || ''}`)
        );

        const vectors = this.calculateTfIdf(documents);

        for (let i = 0; i < tickets.length; i++) {
            await TfidfVector.upsert({
                ticketId: tickets[i].id,
                vector: vectors[i],
                vectorVersion: 1,
            });
        }

        console.log(`Calculated TF-IDF vectors for ${tickets.length} tickets`);
    }

    async getRecommendations(ticketId: string, limit: number = 3, minSimilarity: number = 0.3): Promise<ReplyRecommendation[]> {
        const ticket = await Ticket.findByPk(ticketId, {
            include: [
                {
                    model: TicketActivity,
                    as: 'activities',
                    where: { activityType: 'reply_added' },
                    required: false,
                    order: [['createdAt', 'DESC']],
                },
            ],
        });

        if (!ticket) {
            return [];
        }

        const targetTokens = this.tokenize(`${ticket.title} ${ticket.description || ''}`);

        const existingVectors = await TfidfVector.findAll({
            where: { ticketId: { [Op.ne]: ticketId } },
            include: [{ model: Ticket, as: 'ticket' }],
        });

        if (existingVectors.length === 0) {
            return [];
        }

        const allDocuments = [
            targetTokens,
            ...existingVectors.map((v) => Object.keys(v.vector)),
        ];
        const allVectors = this.calculateTfIdf(allDocuments);
        const targetVector = allVectors[0];

        const similarities: Array<{ ticketId: string; similarity: number; vector: any }> = [];

        for (let i = 0; i < existingVectors.length; i++) {
            const existing = existingVectors[i];
            const similarity = this.cosineSimilarity(targetVector, existing.vector);
            if (similarity >= minSimilarity) {
                similarities.push({
                    ticketId: existing.ticketId,
                    similarity,
                    vector: existing,
                });
            }
        }

        similarities.sort((a, b) => b.similarity - a.similarity);
        const topSimilarities = similarities.slice(0, limit);

        const recommendations: ReplyRecommendation[] = [];

        for (const sim of topSimilarities) {
            const sourceTicket = await Ticket.findByPk(sim.ticketId, {
                include: [
                    {
                        model: TicketActivity,
                        as: 'activities',
                        where: { activityType: 'reply_added' },
                        required: false,
                        order: [['createdAt', 'DESC']],
                    },
                ],
            });

            if (sourceTicket) {
                const lastReply = sourceTicket.activities?.[0];
                const contentSummary = lastReply?.description?.substring(0, 200) || sourceTicket.title;

                const recommendation = ReplyRecommendation.build({
                    sourceTicketId: sim.ticketId,
                    targetTicketId: ticketId,
                    contentSummary,
                    similarityScore: sim.similarity,
                    status: 'suggested',
                });

                recommendations.push(recommendation);
            }
        }

        return recommendations;
    }

    async acceptRecommendation(recommendationId: string, userId: string): Promise<ReplyRecommendation | null> {
        const recommendation = await ReplyRecommendation.findByPk(recommendationId);
        if (!recommendation) {
            return null;
        }

        recommendation.status = 'accepted';
        (recommendation as any).createdBy = userId;
        await recommendation.save();

        return recommendation;
    }

    async rejectRecommendation(recommendationId: string, userId: string): Promise<ReplyRecommendation | null> {
        const recommendation = await ReplyRecommendation.findByPk(recommendationId);
        if (!recommendation) {
            return null;
        }

        recommendation.status = 'rejected';
        (recommendation as any).createdBy = userId;
        await recommendation.save();

        return recommendation;
    }
}

export const recommendationService = new RecommendationService();
