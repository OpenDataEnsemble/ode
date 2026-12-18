---
sidebar_position: 14
---

# Monitor and troubleshoot the server

How to check that a Synkronus server is healthy, and what to look at when the server or the Portal misbehaves. For setting up the server, see [Deployment](/docs/guides/deployment). For problems on a phone, see [Troubleshooting](/docs/using/troubleshooting).

## Monitoring

### Health Check

```bash
curl http://localhost:8080/health
```

Returns `OK` if server is healthy.

### Logging

Structured logging with levels:

- **Debug**: Detailed debugging information
- **Info**: General informational messages
- **Warn**: Warning messages
- **Error**: Error messages

### Metrics

Key metrics to monitor:

- Request rate
- Response times
- Error rates
- Database connection pool
- Active sync operations

## Server problems

### Common Issues

**Database Connection Errors:**
- Verify PostgreSQL is running
- Check connection string format
- Verify database exists
- Check user permissions

**Authentication Failures:**
- Verify JWT_SECRET is set
- Check token expiration
- Verify user credentials

**Sync Failures:**
- Check database connectivity
- Verify client version tracking
- Review server logs

## Portal problems

### Common Issues

**Portal Won't Load:**
- Check backend is running
- Verify API URL configuration
- Check browser console for errors

**Authentication Fails:**
- Verify credentials
- Check JWT_SECRET on server
- Clear localStorage and retry

**API Calls Fail:**
- Check network connectivity
- Verify CORS configuration
- Check server logs
