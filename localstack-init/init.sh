#!/bin/bash
set -e

echo "Creating SQS queue: orders"
awslocal sqs create-queue --queue-name orders --region us-east-1

echo "LocalStack SQS initialized successfully"
awslocal sqs list-queues
